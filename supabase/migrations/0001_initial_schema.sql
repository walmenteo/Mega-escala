-- Mega Escala | Migração inicial
-- Projeto Supabase exclusivo do Mega Escala.
-- Execute este arquivo uma única vez no SQL Editor do projeto correto.
-- Esta migração cria a base estrutural e políticas RLS iniciais.
-- Não contém senhas, tokens ou chaves privadas.

begin;

create extension if not exists pgcrypto;

-- Perfil vinculado à conta autenticada do Supabase.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role text not null default 'volunteer'
    check (role in ('leader', 'volunteer')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Funções/postos que podem ser configurados pelo Líder.
create table if not exists public.church_functions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Qualificações: um Servo do Senhor pode servir em várias funções.
create table if not exists public.volunteer_qualifications (
  user_id uuid not null references public.profiles(id) on delete cascade,
  function_id uuid not null references public.church_functions(id) on delete cascade,
  qualified boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, function_id)
);

-- Eventos/serviços em qualquer dia e horário.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_valid_period check (ends_at > starts_at)
);

-- Quantidade de pessoas necessária em cada função por evento.
create table if not exists public.event_positions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  function_id uuid not null references public.church_functions(id) on delete restrict,
  required_slots integer not null default 1 check (required_slots >= 0),
  priority integer not null default 100,
  notes text,
  created_at timestamptz not null default now(),
  unique (id, event_id),
  unique (event_id, function_id)
);

-- Disponibilidade pontual informada pelo voluntário.
create table if not exists public.volunteer_availability (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  available_date date not null,
  period text not null default 'all_day'
    check (period in ('morning', 'afternoon', 'evening', 'all_day')),
  is_available boolean not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, available_date, period)
);

-- Regras recorrentes simples; restrições mais específicas serão adicionadas
-- pelo módulo de disponibilidade sem alterar a estrutura central.
create table if not exists public.volunteer_recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  period text not null default 'all_day'
    check (period in ('morning', 'afternoon', 'evening', 'all_day')),
  is_available boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, weekday, period)
);

-- Escalas geradas/publicadas. event_id redundante intencionalmente para
-- garantir, via FK composta, que o posto pertence ao mesmo evento.
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  event_position_id uuid not null,
  volunteer_id uuid not null references public.profiles(id) on delete restrict,
  slot_number integer not null check (slot_number > 0),
  status text not null default 'assigned'
    check (status in ('assigned', 'confirmed', 'cannot_attend', 'pending_resolution')),
  assigned_by uuid references public.profiles(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (event_position_id, event_id)
    references public.event_positions(id, event_id) on delete cascade,
  unique (event_position_id, slot_number),
  unique (event_id, volunteer_id)
);

-- Pedidos de ausência/substituição.
create table if not exists public.absence_requests (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  reason text,
  status text not null default 'open'
    check (status in ('open', 'covered', 'rejected', 'cancelled')),
  replacement_id uuid references public.profiles(id) on delete set null,
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Pedidos de troca entre dois voluntários.
create table if not exists public.swap_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  requester_assignment_id uuid not null references public.assignments(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  recipient_assignment_id uuid not null references public.assignments(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'cancelled', 'review_required')),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint swap_different_people check (requester_id <> recipient_id)
);

-- Central de notificações direcionadas.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  related_event_id uuid references public.events(id) on delete set null,
  related_assignment_id uuid references public.assignments(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Registro de auditoria das alterações relevantes.
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Configurações gerais da igreja (inclui futuramente a referência do logotipo).
create table if not exists public.organization_settings (
  id integer primary key default 1 check (id = 1),
  organization_name text not null default 'MEGA CHURCH',
  logo_path text,
  confirmation_deadline_hours integer not null default 48
    check (confirmation_deadline_hours between 1 and 720),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.organization_settings (id, organization_name)
values (1, 'MEGA CHURCH')
on conflict (id) do nothing;

-- Funções auxiliares SECURITY DEFINER evitam recursão nas políticas de profiles.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.active = true
  limit 1;
$$;

create or replace function public.is_active_leader()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'leader', false);
$$;

revoke all on function public.current_user_role() from public;
revoke all on function public.is_active_leader() from public;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_active_leader() to authenticated;

-- Criar perfil automaticamente quando uma conta Auth for criada.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- updated_at automático.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles',
    'church_functions',
    'events',
    'volunteer_availability',
    'volunteer_recurring_rules',
    'assignments',
    'absence_requests',
    'organization_settings'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute procedure public.set_updated_at()',
      t
    );
  end loop;
end;
$$;

-- Ativar RLS em todas as tabelas.
alter table public.profiles enable row level security;
alter table public.church_functions enable row level security;
alter table public.volunteer_qualifications enable row level security;
alter table public.events enable row level security;
alter table public.event_positions enable row level security;
alter table public.volunteer_availability enable row level security;
alter table public.volunteer_recurring_rules enable row level security;
alter table public.assignments enable row level security;
alter table public.absence_requests enable row level security;
alter table public.swap_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;
alter table public.organization_settings enable row level security;

-- Perfis: cada usuário lê o próprio perfil; Líder administra todos.
drop policy if exists "profiles_select_own_or_leader" on public.profiles;
create policy "profiles_select_own_or_leader"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_active_leader()));

drop policy if exists "profiles_update_own_safe_or_leader" on public.profiles;
create policy "profiles_update_own_safe_or_leader"
on public.profiles for update to authenticated
using (id = (select auth.uid()) or (select public.is_active_leader()))
with check (
  (id = (select auth.uid()) and role = (select public.current_user_role()))
  or (select public.is_active_leader())
);

drop policy if exists "profiles_insert_leader_only" on public.profiles;
create policy "profiles_insert_leader_only"
on public.profiles for insert to authenticated
with check ((select public.is_active_leader()));

-- Funções disponíveis para todos os usuários autenticados; gestão só Líder.
drop policy if exists "functions_read_authenticated" on public.church_functions;
create policy "functions_read_authenticated"
on public.church_functions for select to authenticated using (true);
drop policy if exists "functions_manage_leader" on public.church_functions;
create policy "functions_manage_leader"
on public.church_functions for all to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

-- Qualificações: usuário lê as próprias; Líder lê e gerencia todas.
drop policy if exists "qualifications_read_own_or_leader" on public.volunteer_qualifications;
create policy "qualifications_read_own_or_leader"
on public.volunteer_qualifications for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "qualifications_manage_leader" on public.volunteer_qualifications;
create policy "qualifications_manage_leader"
on public.volunteer_qualifications for all to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

-- Eventos: todos veem eventos publicados; Líder vê e administra todos.
drop policy if exists "events_read_published_or_leader" on public.events;
create policy "events_read_published_or_leader"
on public.events for select to authenticated
using (status = 'published' or (select public.is_active_leader()));
drop policy if exists "events_manage_leader" on public.events;
create policy "events_manage_leader"
on public.events for all to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

drop policy if exists "event_positions_read_published_or_leader" on public.event_positions;
create policy "event_positions_read_published_or_leader"
on public.event_positions for select to authenticated
using (
  exists (
    select 1 from public.events e
    where e.id = event_id and e.status = 'published'
  )
  or (select public.is_active_leader())
);
drop policy if exists "event_positions_manage_leader" on public.event_positions;
create policy "event_positions_manage_leader"
on public.event_positions for all to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

-- Disponibilidade: privada para o próprio voluntário e Líder.
drop policy if exists "availability_read_own_or_leader" on public.volunteer_availability;
create policy "availability_read_own_or_leader"
on public.volunteer_availability for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "availability_manage_own_or_leader" on public.volunteer_availability;
create policy "availability_manage_own_or_leader"
on public.volunteer_availability for all to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()))
with check (user_id = (select auth.uid()) or (select public.is_active_leader()));

drop policy if exists "recurring_read_own_or_leader" on public.volunteer_recurring_rules;
create policy "recurring_read_own_or_leader"
on public.volunteer_recurring_rules for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "recurring_manage_own_or_leader" on public.volunteer_recurring_rules;
create policy "recurring_manage_own_or_leader"
on public.volunteer_recurring_rules for all to authenticated
using (user_id = (select auth.uid()) or (select public.is_active_leader()))
with check (user_id = (select auth.uid()) or (select public.is_active_leader()));

-- Escala publicada visível à equipe; alterações somente pelo Líder nesta fase.
drop policy if exists "assignments_read_published_or_leader" on public.assignments;
create policy "assignments_read_published_or_leader"
on public.assignments for select to authenticated
using (
  exists (
    select 1 from public.events e
    where e.id = event_id and e.status = 'published'
  )
  or (select public.is_active_leader())
);
drop policy if exists "assignments_manage_leader" on public.assignments;
create policy "assignments_manage_leader"
on public.assignments for all to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

-- Ausências: solicitante e Líder acompanham; somente Líder resolve nesta fase.
drop policy if exists "absence_read_requester_or_leader" on public.absence_requests;
create policy "absence_read_requester_or_leader"
on public.absence_requests for select to authenticated
using (requester_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "absence_create_own" on public.absence_requests;
create policy "absence_create_own"
on public.absence_requests for insert to authenticated
with check (requester_id = (select auth.uid()));
drop policy if exists "absence_manage_leader" on public.absence_requests;
create policy "absence_manage_leader"
on public.absence_requests for update to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

-- Trocas: somente os dois envolvidos e Líder veem; criação pelo solicitante.
drop policy if exists "swaps_read_participants_or_leader" on public.swap_requests;
create policy "swaps_read_participants_or_leader"
on public.swap_requests for select to authenticated
using (
  requester_id = (select auth.uid())
  or recipient_id = (select auth.uid())
  or (select public.is_active_leader())
);
drop policy if exists "swaps_create_own" on public.swap_requests;
create policy "swaps_create_own"
on public.swap_requests for insert to authenticated
with check (requester_id = (select auth.uid()));
drop policy if exists "swaps_update_recipient_or_leader" on public.swap_requests;
create policy "swaps_update_recipient_or_leader"
on public.swap_requests for update to authenticated
using (recipient_id = (select auth.uid()) or (select public.is_active_leader()))
with check (recipient_id = (select auth.uid()) or (select public.is_active_leader()));

-- Notificações estritamente direcionadas.
drop policy if exists "notifications_read_own_or_leader" on public.notifications;
create policy "notifications_read_own_or_leader"
on public.notifications for select to authenticated
using (recipient_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "notifications_update_own_or_leader" on public.notifications;
create policy "notifications_update_own_or_leader"
on public.notifications for update to authenticated
using (recipient_id = (select auth.uid()) or (select public.is_active_leader()))
with check (recipient_id = (select auth.uid()) or (select public.is_active_leader()));
drop policy if exists "notifications_insert_leader_only" on public.notifications;
create policy "notifications_insert_leader_only"
on public.notifications for insert to authenticated
with check ((select public.is_active_leader()));

-- Auditoria: somente Líder pode consultar; gravação via operações autorizadas.
drop policy if exists "audit_read_leader" on public.audit_logs;
create policy "audit_read_leader"
on public.audit_logs for select to authenticated
using ((select public.is_active_leader()));
drop policy if exists "audit_insert_authenticated" on public.audit_logs;
create policy "audit_insert_authenticated"
on public.audit_logs for insert to authenticated
with check (actor_id = (select auth.uid()));

-- Configuração: leitura autenticada; alteração pelo Líder.
drop policy if exists "settings_read_authenticated" on public.organization_settings;
create policy "settings_read_authenticated"
on public.organization_settings for select to authenticated using (true);
drop policy if exists "settings_manage_leader" on public.organization_settings;
create policy "settings_manage_leader"
on public.organization_settings for update to authenticated
using ((select public.is_active_leader()))
with check ((select public.is_active_leader()));

-- Índices para as consultas mais frequentes.
create index if not exists idx_events_starts_at on public.events (starts_at);
create index if not exists idx_events_status_starts_at on public.events (status, starts_at);
create index if not exists idx_assignments_volunteer on public.assignments (volunteer_id);
create index if not exists idx_assignments_event on public.assignments (event_id);
create index if not exists idx_notifications_recipient_created on public.notifications (recipient_id, created_at desc);
create index if not exists idx_availability_user_date on public.volunteer_availability (user_id, available_date);
create index if not exists idx_audit_logs_created on public.audit_logs (created_at desc);

commit;

-- IMPORTANTE: após criar a primeira conta pelo Supabase Auth, promova-a a Líder
-- manualmente no SQL Editor, substituindo o e-mail abaixo pelo e-mail real:
--
-- update public.profiles p
-- set role = 'leader'
-- from auth.users u
-- where p.id = u.id
--   and u.email = 'SEU_EMAIL_DE_LOGIN';
--
-- Não habilite cadastro público indiscriminado. A criação de contas de voluntários
-- será feita por uma operação administrativa segura no backend (Edge Function).
