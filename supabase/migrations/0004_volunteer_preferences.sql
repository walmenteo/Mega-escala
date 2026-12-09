-- Mega Escala | Preferências e limites pessoais da equipe
begin;

alter table public.profiles
  add column if not exists max_monthly_assignments integer not null default 4,
  add column if not exists avoid_consecutive_days boolean not null default true;

alter table public.profiles
  drop constraint if exists profiles_max_monthly_assignments_check;

alter table public.profiles
  add constraint profiles_max_monthly_assignments_check
  check (max_monthly_assignments between 1 and 31);

grant select (max_monthly_assignments, avoid_consecutive_days) on public.profiles to authenticated;
grant update (max_monthly_assignments, avoid_consecutive_days) on public.profiles to authenticated;

create index if not exists idx_recurring_rules_user_weekday
  on public.volunteer_recurring_rules (user_id, weekday, period);

create index if not exists idx_availability_user_date_period
  on public.volunteer_availability (user_id, available_date, period);

commit;
