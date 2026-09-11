-- Las imágenes de borradores no deben quedar expuestas por una URL pública.
update storage.buckets
set public = false
where id = 'nutricion-recetas';

drop policy if exists "lectura publica nutricion recetas" on storage.objects;

create policy "usuarios autorizados leen imagenes nutricion"
on storage.objects for select to authenticated
using (
  bucket_id = 'nutricion-recetas'
  and exists (
    select 1
    from public.nutricion_recetas receta
    where receta.imagen_path = storage.objects.name
  )
);
