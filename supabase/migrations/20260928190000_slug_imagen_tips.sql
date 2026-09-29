-- Guía de suplementos (ver docs/superpowers/specs/2026-09-28-guia-suplementos-design.md).
-- Cada ficha de Suplementación tiene su página (/nutricion/suplementacion/<slug>)
-- y una imagen opcional en el bucket de Nutrición. Aditiva: el código anterior
-- no lee ni escribe estas columnas.

alter table public.nutricion_tips
  add column if not exists slug text,
  add column if not exists imagen_path text;

-- Slug de las fichas que ya existen, desde el título (mismo criterio que
-- slugDesdeTitulo en lib/ficha-suplemento.ts). Las otras secciones no tienen página.
update public.nutricion_tips
   set slug = coalesce(
         nullif(trim(both '-' from regexp_replace(translate(lower(titulo), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g')), ''),
         'suplemento')
 where seccion = 'suplementacion'
   and slug is null;

create unique index if not exists nutricion_tips_slug_suplementacion
  on public.nutricion_tips (slug)
  where seccion = 'suplementacion';

-- El bucket es privado: la policy de lectura sólo dejaba ver imágenes
-- referenciadas por una receta. Ahora también las de una ficha. Los EXISTS
-- corren con la RLS del que lee: un alumno sólo ve fichas publicadas, así que
-- la imagen de una ficha en borrador sigue sin poder leerse.
drop policy if exists "usuarios autorizados leen imagenes nutricion" on storage.objects;
create policy "usuarios autorizados leen imagenes nutricion"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'nutricion-recetas'
    and (
      exists (select 1 from public.nutricion_recetas receta where receta.imagen_path = objects.name)
      or exists (select 1 from public.nutricion_tips tip where tip.imagen_path = objects.name)
    )
  );
