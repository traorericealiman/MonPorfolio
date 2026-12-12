-- ============================================================================
-- Vidéo principale des projets et CV — à coller UNE FOIS dans
-- Supabase > SQL Editor > New query, puis « Run ». Sans effet si déjà appliqué.
-- ============================================================================

-- 1. Vidéo principale d'un projet (vide = on affiche l'image principale)
alter table projects add column if not exists video_url text not null default '';

-- 2. Espace de stockage des vidéos (lecture publique, 50 Mo max par fichier)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-media', 'project-media', true, 52428800, array['video/*'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 3. Seule l'admin peut ajouter, remplacer ou supprimer des vidéos
drop policy if exists "medias projets : ajout admin" on storage.objects;
drop policy if exists "medias projets : modif admin" on storage.objects;
drop policy if exists "medias projets : suppression admin" on storage.objects;

create policy "medias projets : ajout admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-media' and public.is_admin());
create policy "medias projets : modif admin" on storage.objects for update to authenticated
  using (bucket_id = 'project-media' and public.is_admin())
  with check (bucket_id = 'project-media' and public.is_admin());
create policy "medias projets : suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'project-media' and public.is_admin());

-- 4. CV : lien du CV actuel, enregistré dans le profil (vide = fichier par défaut du site)
alter table profile add column if not exists cv_url text not null default '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cv', 'cv', true, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "cv : ajout admin" on storage.objects;
drop policy if exists "cv : modif admin" on storage.objects;
drop policy if exists "cv : suppression admin" on storage.objects;

create policy "cv : ajout admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'cv' and public.is_admin());
create policy "cv : modif admin" on storage.objects for update to authenticated
  using (bucket_id = 'cv' and public.is_admin())
  with check (bucket_id = 'cv' and public.is_admin());
create policy "cv : suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'cv' and public.is_admin());
