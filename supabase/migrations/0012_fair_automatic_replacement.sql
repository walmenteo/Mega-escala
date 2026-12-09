-- Mega Escala | 0012 - Reposição automática com distribuição justa
-- Prioriza menor carga mensal e quem está há mais tempo sem servir; mantém qualificações e restrições.
begin;

create or replace function public.respond_to_assignment(p_assignment_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_assignment public.assignments%rowtype;
  v_event public.events%rowtype;
  v_position public.event_positions%rowtype;
  v_period text;
  v_replacement uuid;
  v_replacement_name text;
  v_reason text := nullif(left(trim(coalesce(p_reason,'')),500),'');
begin
  if v_uid is null then raise exception 'Faça login para responder à convocação.'; end if;
  select * into v_assignment from public.assignments where id=p_assignment_id for update;
  if not found or v_assignment.volunteer_id<>v_uid then raise exception 'Esta designação não pertence à sua conta.'; end if;
  if v_assignment.status not in ('assigned','confirmed') then raise exception 'Esta convocação já foi respondida.'; end if;
  select * into v_event from public.events where id=v_assignment.event_id;
  if v_event.status<>'published' or v_event.starts_at<=now() then raise exception 'Este evento não aceita mais respostas.'; end if;
  select * into v_position from public.event_positions where id=v_assignment.event_position_id;
  v_period := case when extract(hour from v_event.starts_at at time zone 'America/Sao_Paulo')<12 then 'morning'
                   when extract(hour from v_event.starts_at at time zone 'America/Sao_Paulo')<18 then 'afternoon' else 'evening' end;

  update public.assignments set status='cannot_attend',confirmed_at=null where id=v_assignment.id;
  insert into public.absence_requests(assignment_id,requester_id,reason,status)
  values(v_assignment.id,v_uid,v_reason,'open');

  -- Escolhe automaticamente alguém qualificado, disponível e sem conflito.
  select p.id,p.full_name into v_replacement,v_replacement_name
  from public.profiles p
  join public.volunteer_qualifications q on q.user_id=p.id and q.function_id=v_position.function_id and q.qualified=true
  where p.active=true and p.role in ('leader','volunteer') and p.id<>v_uid
    and coalesce(p.max_monthly_assignments,4) >
      (select count(*) from public.assignments ax join public.events ex on ex.id=ax.event_id
       where ax.volunteer_id=p.id and ax.status in ('assigned','confirmed')
       and date_trunc('month',ex.starts_at at time zone 'America/Sao_Paulo')=date_trunc('month',v_event.starts_at at time zone 'America/Sao_Paulo'))
    and not exists(select 1 from public.assignments ax where ax.event_id=v_event.id and ax.volunteer_id=p.id and ax.status in ('assigned','confirmed'))
    and not exists(select 1 from public.assignments ax join public.events ex on ex.id=ax.event_id
      where ax.volunteer_id=p.id and ax.status in ('assigned','confirmed')
      and ex.starts_at < v_event.ends_at and ex.ends_at > v_event.starts_at)
    and not exists(select 1 from public.volunteer_availability va
      where va.user_id=p.id and va.available_date=(v_event.starts_at at time zone 'America/Sao_Paulo')::date
      and va.is_available=false and va.period in ('all_day',v_period))
    and not exists(select 1 from public.volunteer_recurring_rules rr
      where rr.user_id=p.id and rr.weekday=extract(dow from v_event.starts_at at time zone 'America/Sao_Paulo')::int
      and rr.is_available=false and rr.period in ('all_day',v_period))
    and not exists(select 1 from public.volunteer_monthly_rules mr
      where mr.user_id=p.id and mr.is_available=false
      and mr.day_pattern=case when extract(day from v_event.starts_at at time zone 'America/Sao_Paulo')::int%2=0 then 'even' else 'odd' end
      and mr.period in ('all_day',v_period))
  order by
    case when coalesce(p.avoid_consecutive_days,true) and exists(
      select 1 from public.assignments ax join public.events ex on ex.id=ax.event_id
      where ax.volunteer_id=p.id and ax.status in ('assigned','confirmed')
      and (ex.starts_at at time zone 'America/Sao_Paulo')::date
          between (v_event.starts_at at time zone 'America/Sao_Paulo')::date-1
              and (v_event.starts_at at time zone 'America/Sao_Paulo')::date+1
    ) then 1 else 0 end asc,
    (select count(*) from public.assignments ax join public.events ex on ex.id=ax.event_id
     where ax.volunteer_id=p.id and ax.status in ('assigned','confirmed')
     and date_trunc('month',ex.starts_at at time zone 'America/Sao_Paulo')=date_trunc('month',v_event.starts_at at time zone 'America/Sao_Paulo')) asc,
    (select max(ex.starts_at) from public.assignments ax join public.events ex on ex.id=ax.event_id
     where ax.volunteer_id=p.id and ax.status in ('assigned','confirmed')) asc nulls first,
    random()
  limit 1;

  if v_replacement is not null then
    update public.assignments set volunteer_id=v_replacement,status='assigned',confirmed_at=null,assigned_by=v_uid
      where id=v_assignment.id;
    update public.absence_requests set status='covered',replacement_id=v_replacement,resolved_at=now()
      where assignment_id=v_assignment.id and requester_id=v_uid and status='open';
    insert into public.notifications(recipient_id,type,title,message,related_event_id,related_assignment_id)
    values(v_replacement,'schedule_replacement','Você foi chamado para uma vaga', 'Uma vaga de '||
      (select name from public.church_functions where id=v_position.function_id)||' foi direcionada a você em '||
      v_event.title||', em '||to_char(v_event.starts_at at time zone 'America/Sao_Paulo','DD/MM às HH24:MI')||
      '. Entre em Minha escala para confirmar.',v_event.id,v_assignment.id);
  else
    insert into public.notifications(recipient_id,type,title,message,related_event_id,related_assignment_id)
    select p.id,'schedule_vacancy','Vaga aberta na escala',
      'A vaga de '||(select name from public.church_functions where id=v_position.function_id)||
      ' em '||v_event.title||' ('||to_char(v_event.starts_at at time zone 'America/Sao_Paulo','DD/MM às HH24:MI')||
      ') está aberta para candidatura.',v_event.id,v_assignment.id
    from public.profiles p where p.active=true and p.role='leader';
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_uid,'decline_assignment','assignment',v_assignment.id::text,
    jsonb_build_object('reason_provided',v_reason is not null,'replacement_id',v_replacement));
  return jsonb_build_object('success',true,'replacement_found',v_replacement is not null,'replacement_name',v_replacement_name);
end;
$$;

revoke all on function public.respond_to_assignment(uuid,text) from public,anon;
grant execute on function public.respond_to_assignment(uuid,text) to authenticated;

commit;
