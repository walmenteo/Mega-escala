-- Mega Escala | 0011 - Líderes qualificados podem substituir Servos
-- Mantém as mesmas regras de qualificação, disponibilidade, conflitos e limite mensal.
-- Mega Escala | Correção: líderes habilitados também podem cobrir vagas automaticamente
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
    p.full_name asc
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

create or replace function public.claim_open_schedule_slot(p_event_position_id uuid,p_slot_number integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_position public.event_positions%rowtype;
  v_event public.events%rowtype;
  v_existing public.assignments%rowtype;
  v_period text;
  v_assignment_id uuid;
begin
  if v_uid is null then raise exception 'Faça login para se candidatar.'; end if;
  if p_slot_number<1 then raise exception 'Vaga inválida.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_event_position_id::text));
  select * into v_position from public.event_positions where id=p_event_position_id;
  if not found then raise exception 'Esta vaga não existe.'; end if;
  select * into v_event from public.events where id=v_position.event_id;
  if v_event.status<>'published' or v_event.starts_at<=now() then raise exception 'Esta vaga não está aberta para candidatura.'; end if;
  if p_slot_number>v_position.required_slots then raise exception 'Esta posição não possui essa vaga.'; end if;
  if not exists(select 1 from public.profiles where id=v_uid and active=true and role='volunteer') then raise exception 'Somente Servos ativos podem se candidatar.'; end if;
  if not exists(select 1 from public.volunteer_qualifications where user_id=v_uid and function_id=v_position.function_id and qualified=true) then raise exception 'Você ainda não está habilitado para esta função.'; end if;
  if exists(select 1 from public.assignments where event_id=v_event.id and volunteer_id=v_uid and status in ('assigned','confirmed')) then raise exception 'Você já está escalado neste evento.'; end if;
  if exists(select 1 from public.assignments a join public.events e on e.id=a.event_id where a.volunteer_id=v_uid and a.status in ('assigned','confirmed') and e.starts_at<v_event.ends_at and e.ends_at>v_event.starts_at) then raise exception 'Você já tem outro compromisso nesse horário.'; end if;
  if (select count(*) from public.assignments a join public.events e on e.id=a.event_id where a.volunteer_id=v_uid and a.status in ('assigned','confirmed') and date_trunc('month',e.starts_at at time zone 'America/Sao_Paulo')=date_trunc('month',v_event.starts_at at time zone 'America/Sao_Paulo'))
    >= coalesce((select max_monthly_assignments from public.profiles where id=v_uid),4) then raise exception 'Você atingiu seu limite mensal de escalas.'; end if;
  v_period := case when extract(hour from v_event.starts_at at time zone 'America/Sao_Paulo')<12 then 'morning'
                   when extract(hour from v_event.starts_at at time zone 'America/Sao_Paulo')<18 then 'afternoon' else 'evening' end;
  if exists(select 1 from public.volunteer_availability where user_id=v_uid and available_date=(v_event.starts_at at time zone 'America/Sao_Paulo')::date and is_available=false and period in ('all_day',v_period))
    or exists(select 1 from public.volunteer_recurring_rules where user_id=v_uid and weekday=extract(dow from v_event.starts_at at time zone 'America/Sao_Paulo')::int and is_available=false and period in ('all_day',v_period))
    or exists(select 1 from public.volunteer_monthly_rules where user_id=v_uid and is_available=false and day_pattern=case when extract(day from v_event.starts_at at time zone 'America/Sao_Paulo')::int%2=0 then 'even' else 'odd' end and period in ('all_day',v_period))
  then raise exception 'Sua disponibilidade cadastrada impede esta escala.'; end if;

  select * into v_existing from public.assignments where event_position_id=p_event_position_id and slot_number=p_slot_number for update;
  if found then
    if v_existing.status not in ('cannot_attend','pending_resolution') then raise exception 'Esta vaga já foi preenchida.'; end if;
    update public.assignments set volunteer_id=v_uid,status='assigned',confirmed_at=null,assigned_by=v_uid where id=v_existing.id returning id into v_assignment_id;
    update public.absence_requests set status='covered',replacement_id=v_uid,resolved_at=now()
      where assignment_id=v_existing.id and status='open';
  else
    insert into public.assignments(event_id,event_position_id,volunteer_id,slot_number,status,assigned_by)
    values(v_event.id,p_event_position_id,v_uid,p_slot_number,'assigned',v_uid) returning id into v_assignment_id;
  end if;
  insert into public.notifications(recipient_id,type,title,message,related_event_id,related_assignment_id)
  select p.id,'schedule_slot_claimed','Vaga preenchida por candidatura',
    (select full_name from public.profiles where id=v_uid)||' se candidatou e ocupou a vaga de '||
    (select name from public.church_functions where id=v_position.function_id)||' em '||v_event.title||'.',
    v_event.id,v_assignment_id
  from public.profiles p where p.active=true and p.role='leader';
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_uid,'claim_open_schedule_slot','assignment',v_assignment_id::text,
    jsonb_build_object('event_id',v_event.id,'position_id',p_event_position_id,'slot_number',p_slot_number));
  return jsonb_build_object('success',true,'assignment_id',v_assignment_id);
end;
$$;

revoke all on function public.respond_to_assignment(uuid,text) from public,anon;
revoke all on function public.claim_open_schedule_slot(uuid,integer) from public,anon;
grant execute on function public.respond_to_assignment(uuid,text) to authenticated;
grant execute on function public.claim_open_schedule_slot(uuid,integer) to authenticated;

commit;
