-- Aumenta o limite do logotipo e permite os ícones PWA gerados pelo sistema.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'church-branding',
  'church-branding',
  true,
  15728640,
  array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 15728640,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

drop policy if exists church_branding_leader_insert on storage.objects;
create policy church_branding_leader_insert
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'church-branding'
  and name in (
    'church-logo',
    'pwa-icon-192.png',
    'pwa-icon-512.png',
    'pwa-icon-180.png'
  )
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
  and name in (
    'church-logo',
    'pwa-icon-192.png',
    'pwa-icon-512.png',
    'pwa-icon-180.png'
  )
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
)
with check (
  bucket_id = 'church-branding'
  and name in (
    'church-logo',
    'pwa-icon-192.png',
    'pwa-icon-512.png',
    'pwa-icon-180.png'
  )
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'leader' and p.active = true
  )
);

commit;
