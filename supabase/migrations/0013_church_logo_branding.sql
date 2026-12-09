-- Identidade visual da igreja: logotipo público e alteração restrita ao Líder.
begin;

create table if not exists public.church_settings (
  id smallint primary key default 1 check (id = 1),
  logo_url text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

insert into public.church_settings (id, logo_url)
values (1, null)
on conflict (id) do nothing;

alter table public.church_settings enable row level security;
grant select on public.church_settings to anon, authenticated;
drop policy if exists church_settings_public_read on public.church_settings;
create policy church_settings_public_read
on public.church_settings for select
to anon, authenticated
using (true);

grant insert, update on public.church_settings to authenticated;
drop policy if exists church_settings_leader_insert on public.church_settings;
create policy church_settings_leader_insert
on public.church_settings for insert
to authenticated
with check (
  id = 1 and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
);
drop policy if exists church_settings_leader_update on public.church_settings;
create policy church_settings_leader_update
on public.church_settings for update
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
)
with check (
  id = 1 and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('church-branding', 'church-branding', true, 3145728, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set
  public = true,
  file_size_limit = 3145728,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

drop policy if exists church_branding_public_read on storage.objects;
create policy church_branding_public_read
on storage.objects for select
to anon, authenticated
using (bucket_id = 'church-branding');

drop policy if exists church_branding_leader_insert on storage.objects;
create policy church_branding_leader_insert
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'church-branding'
  and name = 'church-logo'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
);

drop policy if exists church_branding_leader_update on storage.objects;
create policy church_branding_leader_update
on storage.objects for update
to authenticated
using (
  bucket_id = 'church-branding'
  and name = 'church-logo'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
)
with check (
  bucket_id = 'church-branding'
  and name = 'church-logo'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
);

commit;
