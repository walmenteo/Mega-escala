-- Mega Escala | Funções personalizadas e limpeza protegida do ambiente de testes
begin;

-- Corrige a lista padrão introduzida na migração 0005: Câmera 2 não é padrão.
update public.church_functions
set active = false
where lower(btrim(name)) = lower('Câmera 2');

-- Mantém as três funções padrão ativas; funções personalizadas existentes
-- continuam preservadas e podem ser reativadas pelo Líder.
update public.church_functions
set active = true
where name in ('Torre', 'Câmera 1', 'Câmera 3');

-- Operação transacional chamada exclusivamente pela Edge Function com service role.
create or replace function public.reset_mega_escala_test_environment(p_actor uuid)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted uuid[];
begin
  if p_actor is null or not exists (
    select 1 from public.profiles
    where id = p_actor and role = 'system_admin' and active = true
  ) then
    raise exception 'Somente o administrador principal ativo pode limpar o ambiente.';
  end if;

  select coalesce(array_agg(id), array[]::uuid[])
  into v_deleted
  from public.profiles
  where id <> p_actor;

  delete from public.absence_requests;
  delete from public.swap_requests;
  delete from public.notifications;
  delete from public.assignments;
  delete from public.event_positions;
  delete from public.events;
  delete from public.volunteer_availability;
  delete from public.volunteer_recurring_rules;
  delete from public.volunteer_monthly_rules;
  delete from public.volunteer_qualifications;
  delete from public.audit_logs;

  delete from public.profiles where id <> p_actor;

  delete from public.church_functions
  where name not in ('Torre', 'Câmera 1', 'Câmera 3');

  update public.church_functions
  set active = true,
      display_order = case name
        when 'Torre' then 1
        when 'Câmera 1' then 2
        when 'Câmera 3' then 3
        else display_order
      end
  where name in ('Torre', 'Câmera 1', 'Câmera 3');

  update public.church_functions
  set active = false
  where lower(btrim(name)) = lower('Câmera 2');

  update public.organization_settings
  set logo_path = null, updated_by = p_actor, updated_at = now()
  where id = 1;

  insert into public.audit_logs(actor_id, action, entity_type, details)
  values (
    p_actor,
    'reset_test_environment',
    'system',
    jsonb_build_object('deleted_profiles', cardinality(v_deleted), 'preserved_admin', true)
  );

  return v_deleted;
end;
$$;

revoke all on function public.reset_mega_escala_test_environment(uuid) from public, anon, authenticated;
grant execute on function public.reset_mega_escala_test_environment(uuid) to service_role;

commit;
