-- Mega Escala | Funções padrão, regras pares/ímpares e leitura da escala publicada
begin;

insert into public.church_functions (name, description, active, display_order)
values
  ('Torre', 'Operação da transmissão e torre.', true, 1),
  ('Câmera 1', 'Operação da câmera principal.', true, 2),
  ('Câmera 2', 'Operação da segunda câmera.', true, 3),
  ('Câmera 3', 'Operação da câmera secundária.', true, 4)
on conflict (name) do update
set description = excluded.description,
    active = true,
    display_order = excluded.display_order;

-- A lista operacional fica padronizada nas quatro funções da MEGA CHURCH.
update public.church_functions set active = false where name not in ('Torre', 'Câmera 1', 'Câmera 2', 'Câmera 3');

-- Regras mensais recorrentes: dias pares ou ímpares, com período configurável.
create table if not exists public.volunteer_monthly_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  day_pattern text not null check (day_pattern in ('even', 'odd')),
  period text not null default 'all_day'
    check (period in ('morning', 'afternoon', 'evening', 'all_day')),
  is_available boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day_pattern, period)
);

alter table public.volunteer_monthly_rules enable row level security;
grant select, insert, update, delete on public.volunteer_monthly_rules to authenticated;
drop policy if exists "monthly_rules_read_own_or_leader" on public.volunteer_monthly_rules;
create policy "monthly_rules_read_own_or_leader"
on public.volunteer_monthly_rules for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "monthly_rules_manage_own_or_leader" on public.volunteer_monthly_rules;
create policy "monthly_rules_manage_own_or_leader"
on public.volunteer_monthly_rules for all to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()))
with check (user_id = (select auth.uid()) or (select public.is_active_leader()));

create index if not exists idx_monthly_rules_user_pattern
  on public.volunteer_monthly_rules (user_id, day_pattern, period);

-- A equipe pode consultar nomes de pessoas que aparecem em escalas publicadas.
drop policy if exists "profiles_read_published_schedule_team" on public.profiles;
create policy "profiles_read_published_schedule_team"
on public.profiles for select to authenticated
using (
  exists (
    select 1
    from public.assignments a
    join public.events e on e.id = a.event_id
    where a.volunteer_id = profiles.id
      and e.status = 'published'
  )
);

commit;
