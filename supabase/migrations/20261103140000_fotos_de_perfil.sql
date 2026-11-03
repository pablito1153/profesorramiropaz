-- Fotos de perfil de alumnos y admins, para la conversación (cada mensaje
-- lleva la foto de quien lo escribió) y el perfil. Aditiva: el código
-- anterior no conoce estas columnas ni el bucket.

alter table public.alumnos add column foto_perfil_path text;
alter table public.admins add column foto_perfil_path text;

-- Bucket privado y sin policies en storage.objects: sólo la service role
-- sube, borra y firma links (igual que progreso-fotos). El navegador manda
-- WebP, o JPEG si no puede codificar WebP (Safari en iPhone).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-perfil', 'fotos-perfil', false, 1048576, array['image/webp', 'image/jpeg']);
