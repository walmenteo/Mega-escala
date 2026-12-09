-- Mega Escala | Confirmação de presença pelo próprio voluntário
begin;

-- Voluntários podem alterar somente os campos de confirmação da própria designação.
-- O Líder continua com a política administrativa existente.
revoke update on table public.assignments from authenticated;
grant update (status, confirmed_at) on table public.assignments to authenticated;

drop policy if exists "assignments_confirm_own" on public.assignments;
create policy "assignments_confirm_own"
on public.assignments for update to authenticated
using (
  volunteer_id = (select auth.uid())
  and status = 'assigned'
  and exists (
    select 1 from public.events e
    where e.id = assignments.event_id
      and e.status = 'published'
      and e.starts_at > now()
  )
)
with check (
  volunteer_id = (select auth.uid())
  and status = 'confirmed'
  and confirmed_at is not null
  and exists (
    select 1 from public.events e
    where e.id = assignments.event_id
      and e.status = 'published'
      and e.starts_at > now()
  )
);

commit;
