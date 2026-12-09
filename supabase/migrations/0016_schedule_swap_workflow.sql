-- Mega Escala | Solicitação e efetivação segura de trocas entre Servos
begin;

create index if not exists idx_swap_requests_participants_created
  on public.swap_requests(requester_id, recipient_id, created_at desc);
create unique index if not exists idx_swap_requests_one_pending_pair
  on public.swap_requests(requester_assignment_id, recipient_assignment_id)
  where status = 'pending';

create or replace function public.request_schedule_swap(
  p_requester_assignment_id uuid,
  p_recipient_assignment_id uuid
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_a public.assignments%rowtype;
  v_b public.assignments%rowtype;
  v_ea public.events%rowtype;
  v_eb public.events%rowtype;
  v_pa public.event_positions%rowtype;
  v_pb public.event_positions%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'Faça login para solicitar uma troca.'; end if;
  if p_requester_assignment_id = p_recipient_assignment_id then raise exception 'Selecione duas escalas diferentes.'; end if;
  perform pg_advisory_xact_lock(hashtext(least(p_requester_assignment_id::text,p_recipient_assignment_id::text)));
  perform pg_advisory_xact_lock(hashtext(greatest(p_requester_assignment_id::text,p_recipient_assignment_id::text)));

  select * into v_a from public.assignments where id=p_requester_assignment_id for update;
  select * into v_b from public.assignments where id=p_recipient_assignment_id for update;
  if not found or v_a.id is null or v_b.id is null then raise exception 'Uma das escalas não existe mais.'; end if;
  if not exists(select 1 from public.profiles where id=v_uid and active=true and role='volunteer') then raise exception 'Somente Servos ativos podem solicitar trocas.'; end if;
  if v_a.volunteer_id<>v_uid then raise exception 'Você só pode oferecer uma escala que está no seu nome.'; end if;
  if v_b.volunteer_id=v_uid then raise exception 'A outra escala precisa pertencer a outro Servo.'; end if;
  if v_a.status not in ('assigned','confirmed') or v_b.status not in ('assigned','confirmed') then raise exception 'Uma das escalas já não está disponível para troca.'; end if;

  select * into v_ea from public.events where id=v_a.event_id;
  select * into v_eb from public.events where id=v_b.event_id;
  if v_ea.status<>'published' or v_eb.status<>'published' or v_ea.starts_at<=now() or v_eb.starts_at<=now() then
    raise exception 'Só é possível trocar escalas futuras já publicadas.';
  end if;
  if not exists(select 1 from public.profiles where id=v_b.volunteer_id and active=true and role='volunteer') then raise exception 'O destinatário não está ativo como Servo.'; end if;
  if exists(select 1 from public.swap_requests where status='pending' and (requester_assignment_id in (v_a.id,v_b.id) or recipient_assignment_id in (v_a.id,v_b.id))) then
    raise exception 'Uma dessas escalas já possui uma solicitação de troca pendente.';
  end if;

  insert into public.swap_requests(requester_id,requester_assignment_id,recipient_id,recipient_assignment_id)
  values(v_uid,v_a.id,v_b.volunteer_id,v_b.id) returning id into v_id;

  insert into public.notifications(recipient_id,type,title,message,related_event_id,related_assignment_id)
  values(v_b.volunteer_id,'schedule_swap_request','Pedido de troca de escala',
    (select full_name from public.profiles where id=v_uid)||' propôs trocar a escala "'||v_ea.title||
    '" ('||to_char(v_ea.starts_at at time zone 'America/Sao_Paulo','DD/MM às HH24:MI')||
    ') pela sua escala "'||v_eb.title||'" ('||
    to_char(v_eb.starts_at at time zone 'America/Sao_Paulo','DD/MM às HH24:MI')||'). Acesse Solicitações para responder.',
    v_ea.id,v_a.id);
  return jsonb_build_object('success',true,'request_id',v_id);
end;
$$;

create or replace function public.respond_schedule_swap(p_request_id uuid,p_accept boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.swap_requests%rowtype;
  v_a public.assignments%rowtype;
  v_b public.assignments%rowtype;
  v_ea public.events%rowtype;
  v_eb public.events%rowtype;
  v_pa public.event_positions%rowtype;
  v_pb public.event_positions%rowtype;
  v_period_a text;
  v_period_b text;
begin
  if v_uid is null then raise exception 'Faça login para responder.'; end if;
  select * into v_req from public.swap_requests where id=p_request_id for update;
  if not found or v_req.recipient_id<>v_uid then raise exception 'Este pedido não pertence à sua conta.'; end if;
  if v_req.status<>'pending' then raise exception 'Este pedido já foi respondido ou cancelado.'; end if;
  if not p_accept then
    update public.swap_requests set status='rejected',responded_at=now() where id=v_req.id;
    insert into public.notifications(recipient_id,type,title,message)
    values(v_req.requester_id,'schedule_swap_rejected','Troca recusada','O outro Servo recusou sua solicitação de troca.');
    return jsonb_build_object('success',true,'accepted',false);
  end if;

  perform pg_advisory_xact_lock(hashtext(least(v_req.requester_assignment_id::text,v_req.recipient_assignment_id::text)));
  perform pg_advisory_xact_lock(hashtext(greatest(v_req.requester_assignment_id::text,v_req.recipient_assignment_id::text)));
  select * into v_a from public.assignments where id=v_req.requester_assignment_id for update;
  select * into v_b from public.assignments where id=v_req.recipient_assignment_id for update;
  if v_a.id is null or v_b.id is null or v_a.volunteer_id<>v_req.requester_id or v_b.volunteer_id<>v_req.recipient_id
     or v_a.status not in ('assigned','confirmed') or v_b.status not in ('assigned','confirmed') then
    raise exception 'As escalas mudaram desde a solicitação. A troca não foi realizada.';
  end if;
  select * into v_ea from public.events where id=v_a.event_id;
  select * into v_eb from public.events where id=v_b.event_id;
  if v_ea.status<>'published' or v_eb.status<>'published' or v_ea.starts_at<=now() or v_eb.starts_at<=now() then
    raise exception 'Uma das escalas não é mais futura e publicada.';
  end if;
  select * into v_pa from public.event_positions where id=v_a.event_position_id;
  select * into v_pb from public.event_positions where id=v_b.event_position_id;

  if not exists(select 1 from public.volunteer_qualifications where user_id=v_req.recipient_id and function_id=v_pa.function_id and qualified=true)
     or not exists(select 1 from public.volunteer_qualifications where user_id=v_req.requester_id and function_id=v_pb.function_id and qualified=true) then
    raise exception 'A troca não pode ser aceita: um dos Servos não está habilitado para a função do outro.';
  end if;

  if exists(select 1 from public.assignments x join public.events e on e.id=x.event_id
    where x.volunteer_id=v_req.recipient_id and x.id not in (v_a.id,v_b.id) and x.status in ('assigned','confirmed')
    and e.starts_at<v_ea.ends_at and e.ends_at>v_ea.starts_at)
    or exists(select 1 from public.assignments x join public.events e on e.id=x.event_id
    where x.volunteer_id=v_req.requester_id and x.id not in (v_a.id,v_b.id) and x.status in ('assigned','confirmed')
    and e.starts_at<v_eb.ends_at and e.ends_at>v_eb.starts_at) then
    raise exception 'A troca criaria conflito com outro compromisso de um dos Servos.';
  end if;

  if (select count(*) from public.assignments x join public.events e on e.id=x.event_id
      where x.volunteer_id=v_req.recipient_id and x.id<>v_b.id and x.status in ('assigned','confirmed')
      and date_trunc('month',e.starts_at at time zone 'America/Sao_Paulo')=date_trunc('month',v_ea.starts_at at time zone 'America/Sao_Paulo'))
      >= coalesce((select max_monthly_assignments from public.profiles where id=v_req.recipient_id),4)
     or (select count(*) from public.assignments x join public.events e on e.id=x.event_id
      where x.volunteer_id=v_req.requester_id and x.id<>v_a.id and x.status in ('assigned','confirmed')
      and date_trunc('month',e.starts_at at time zone 'America/Sao_Paulo')=date_trunc('month',v_eb.starts_at at time zone 'America/Sao_Paulo'))
      >= coalesce((select max_monthly_assignments from public.profiles where id=v_req.requester_id),4) then
    raise exception 'A troca ultrapassaria o limite mensal de escalas de um dos Servos.';
  end if;

  v_period_a:=case when extract(hour from v_ea.starts_at at time zone 'America/Sao_Paulo')<12 then 'morning' when extract(hour from v_ea.starts_at at time zone 'America/Sao_Paulo')<18 then 'afternoon' else 'evening' end;
  v_period_b:=case when extract(hour from v_eb.starts_at at time zone 'America/Sao_Paulo')<12 then 'morning' when extract(hour from v_eb.starts_at at time zone 'America/Sao_Paulo')<18 then 'afternoon' else 'evening' end;
  if exists(select 1 from public.volunteer_availability where user_id=v_req.recipient_id and available_date=(v_ea.starts_at at time zone 'America/Sao_Paulo')::date and is_available=false and period in ('all_day',v_period_a))
     or exists(select 1 from public.volunteer_recurring_rules where user_id=v_req.recipient_id and weekday=extract(dow from v_ea.starts_at at time zone 'America/Sao_Paulo')::int and is_available=false and period in ('all_day',v_period_a))
     or exists(select 1 from public.volunteer_monthly_rules where user_id=v_req.recipient_id and day_pattern=case when extract(day from v_ea.starts_at at time zone 'America/Sao_Paulo')::int%2=0 then 'even' else 'odd' end and is_available=false and period in ('all_day',v_period_a))
     or exists(select 1 from public.volunteer_availability where user_id=v_req.requester_id and available_date=(v_eb.starts_at at time zone 'America/Sao_Paulo')::date and is_available=false and period in ('all_day',v_period_b))
     or exists(select 1 from public.volunteer_recurring_rules where user_id=v_req.requester_id and weekday=extract(dow from v_eb.starts_at at time zone 'America/Sao_Paulo')::int and is_available=false and period in ('all_day',v_period_b))
     or exists(select 1 from public.volunteer_monthly_rules where user_id=v_req.requester_id and day_pattern=case when extract(day from v_eb.starts_at at time zone 'America/Sao_Paulo')::int%2=0 then 'even' else 'odd' end and is_available=false and period in ('all_day',v_period_b)) then
    raise exception 'A disponibilidade cadastrada impede essa troca.';
  end if;

  update public.assignments set volunteer_id=v_req.recipient_id,status='assigned',confirmed_at=null,assigned_by=v_uid where id=v_a.id;
  update public.assignments set volunteer_id=v_req.requester_id,status='assigned',confirmed_at=null,assigned_by=v_uid where id=v_b.id;
  update public.swap_requests set status='accepted',responded_at=now() where id=v_req.id;

  insert into public.notifications(recipient_id,type,title,message,related_event_id,related_assignment_id)
  values
   (v_req.requester_id,'schedule_swap_accepted','Troca realizada','Sua troca foi aceita. Confira sua nova escala.',v_eb.id,v_b.id),
   (v_req.recipient_id,'schedule_swap_completed','Troca realizada','A troca foi concluída. Confira sua nova escala.',v_ea.id,v_a.id);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
  values(v_uid,'accept_schedule_swap','swap_request',v_req.id::text,
    jsonb_build_object('requester_assignment_id',v_a.id,'recipient_assignment_id',v_b.id));
  return jsonb_build_object('success',true,'accepted',true);
end;
$$;

revoke all on function public.request_schedule_swap(uuid,uuid) from public;
revoke all on function public.respond_schedule_swap(uuid,boolean) from public;
grant execute on function public.request_schedule_swap(uuid,uuid) to authenticated;
grant execute on function public.respond_schedule_swap(uuid,boolean) to authenticated;

commit;
