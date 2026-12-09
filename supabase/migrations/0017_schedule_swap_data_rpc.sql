begin;
create or replace function public.get_schedule_swap_data()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid();
begin
 if v_uid is null then raise exception 'Faça login para consultar as trocas.'; end if;
 return jsonb_build_object(
  'mine',(select coalesce(jsonb_agg(jsonb_build_object('assignment_id',a.id,'event_id',e.id,'event_title',e.title,'starts_at',e.starts_at,'ends_at',e.ends_at,'function_name',cf.name,'status',a.status,'volunteer_id',a.volunteer_id) order by e.starts_at),'[]'::jsonb)
    from public.assignments a join public.events e on e.id=a.event_id join public.event_positions ep on ep.id=a.event_position_id join public.church_functions cf on cf.id=ep.function_id
    where a.volunteer_id=v_uid and a.status in ('assigned','confirmed') and e.status='published' and e.starts_at>now()),
  'candidates',(select coalesce(jsonb_agg(jsonb_build_object('assignment_id',a.id,'event_id',e.id,'event_title',e.title,'starts_at',e.starts_at,'ends_at',e.ends_at,'function_name',cf.name,'status',a.status,'volunteer_id',a.volunteer_id,'volunteer_name',p.full_name) order by e.starts_at),'[]'::jsonb)
    from public.assignments a join public.events e on e.id=a.event_id join public.event_positions ep on ep.id=a.event_position_id join public.church_functions cf on cf.id=ep.function_id join public.profiles p on p.id=a.volunteer_id
    where a.volunteer_id<>v_uid and a.status in ('assigned','confirmed') and e.status='published' and e.starts_at>now() and p.active=true and p.role='volunteer'),
  'requests',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'created_at',r.created_at,'requester_id',r.requester_id,'recipient_id',r.recipient_id,'requester_name',rq.full_name,'recipient_name',rp.full_name,'requester_event',ea.title,'requester_starts_at',ea.starts_at,'requester_function',fa.name,'recipient_event',eb.title,'recipient_starts_at',eb.starts_at,'recipient_function',fb.name) order by r.created_at desc),'[]'::jsonb)
    from public.swap_requests r join public.profiles rq on rq.id=r.requester_id join public.profiles rp on rp.id=r.recipient_id
    join public.assignments aa on aa.id=r.requester_assignment_id join public.events ea on ea.id=aa.event_id join public.event_positions epa on epa.id=aa.event_position_id join public.church_functions fa on fa.id=epa.function_id
    join public.assignments ab on ab.id=r.recipient_assignment_id join public.events eb on eb.id=ab.event_id join public.event_positions epb on epb.id=ab.event_position_id join public.church_functions fb on fb.id=epb.function_id
    where r.requester_id=v_uid or r.recipient_id=v_uid)
 );
end; $$;
revoke all on function public.get_schedule_swap_data() from public;
grant execute on function public.get_schedule_swap_data() to authenticated;
commit;