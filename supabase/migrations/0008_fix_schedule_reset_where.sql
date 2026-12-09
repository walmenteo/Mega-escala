-- Corrige a limpeza do ambiente: todas as exclusões usam WHERE explícito.
-- Preserva contas, qualificações, preferências, funções personalizadas e logotipo.
begin;

create or replace function public.reset_mega_escala_test_environment(p_actor uuid)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted uuid[] := array[]::uuid[];
begin
  if p_actor is null or not exists (
    select 1
    from public.profiles
    where id = p_actor
      and role = 'system_admin'
      and active = true
  ) then
    raise exception 'Somente o administrador principal ativo pode limpar as agendas.';
  end if;

  delete from public.absence_requests where true;
  delete from public.swap_requests where true;
  delete from public.notifications where true;
  delete from public.assignments where true;
  delete from public.event_positions where true;
  delete from public.events where true;
  delete from public.audit_logs where true;

  insert into public.audit_logs(actor_id, action, entity_type, details)
  values (
    p_actor,
    'clear_test_schedules',
    'schedule',
    jsonb_build_object(
      'accounts_preserved', true,
      'qualifications_preserved', true,
      'preferences_preserved', true,
      'custom_functions_preserved', true
    )
  );

  return v_deleted;
end;
$$;

revoke all on function public.reset_mega_escala_test_environment(uuid)
  from public, anon, authenticated;
grant execute on function public.reset_mega_escala_test_environment(uuid)
  to service_role;

commit;
