-- Mega Escala | Identidade de acesso e provisionamento inicial
begin;

alter table public.profiles
  add column if not exists username text,
  add column if not exists must_change_password boolean not null default true;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('system_admin', 'leader', 'volunteer'));

create unique index if not exists profiles_username_unique
  on public.profiles (lower(username))
  where username is not null;

create or replace function public.is_active_leader()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('leader', 'system_admin'), false);
$$;

-- Campos de controle de acesso não podem ser alterados pelo próprio usuário.
create or replace function public.protect_profile_security_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_active_leader() then
    if new.role is distinct from old.role
      or new.active is distinct from old.active
      or new.username is distinct from old.username
      or new.must_change_password is distinct from old.must_change_password then
      raise exception 'Campos de segurança só podem ser alterados pela liderança.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_security_fields on public.profiles;
create trigger protect_profile_security_fields
before update on public.profiles
for each row execute procedure public.protect_profile_security_fields();

grant select (id, full_name, phone, role, active, username, must_change_password, created_at, updated_at)
on public.profiles to authenticated;

commit;
