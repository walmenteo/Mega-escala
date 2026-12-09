begin;

-- Auditoria automática das principais operações de escala.
-- O registro é feito no banco, inclusive quando a alteração ocorre por RPC.
create or replace function public.log_mega_escala_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
  v_entity_id text;
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new) - 'phone';
    v_entity_id := coalesce(v_new ->> 'id', concat_ws(':', v_new ->> 'user_id', v_new ->> 'function_id'));
    v_action := 'insert_' || tg_table_name;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old) - 'phone';
    v_new := to_jsonb(new) - 'phone';
    v_entity_id := coalesce(v_new ->> 'id', v_old ->> 'id', concat_ws(':', v_new ->> 'user_id', v_new ->> 'function_id'));
    if v_old = v_new then
      return new;
    end if;
    v_action := 'update_' || tg_table_name;
  else
    v_old := to_jsonb(old) - 'phone';
    v_entity_id := coalesce(v_old ->> 'id', concat_ws(':', v_old ->> 'user_id', v_old ->> 'function_id'));
    v_action := 'delete_' || tg_table_name;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    v_actor,
    v_action,
    tg_table_name,
    v_entity_id,
    jsonb_build_object(
      'operation', tg_op,
      'old', case when tg_op in ('UPDATE','DELETE') then v_old else null end,
      'new', case when tg_op in ('INSERT','UPDATE') then v_new else null end
    )
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists audit_events_changes on public.events;
create trigger audit_events_changes
after insert or update or delete on public.events
for each row execute function public.log_mega_escala_change();

drop trigger if exists audit_event_positions_changes on public.event_positions;
create trigger audit_event_positions_changes
after insert or update or delete on public.event_positions
for each row execute function public.log_mega_escala_change();

drop trigger if exists audit_assignments_changes on public.assignments;
create trigger audit_assignments_changes
after insert or update or delete on public.assignments
for each row execute function public.log_mega_escala_change();

drop trigger if exists audit_profiles_changes on public.profiles;
create trigger audit_profiles_changes
after insert or update or delete on public.profiles
for each row execute function public.log_mega_escala_change();

drop trigger if exists audit_volunteer_qualifications_changes on public.volunteer_qualifications;
create trigger audit_volunteer_qualifications_changes
after insert or update or delete on public.volunteer_qualifications
for each row execute function public.log_mega_escala_change();

drop trigger if exists audit_church_functions_changes on public.church_functions;
create trigger audit_church_functions_changes
after insert or update or delete on public.church_functions
for each row execute function public.log_mega_escala_change();

-- Somente Líder consulta auditoria. Não há política de UPDATE ou DELETE
-- para authenticated, preservando a integridade do histórico.
drop policy if exists audit_read_leader on public.audit_logs;
create policy audit_read_leader
on public.audit_logs for select to authenticated
using ((select public.is_active_leader()));

commit;
