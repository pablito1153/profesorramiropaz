-- Link de video tutorial (YouTube u otro), opcional, para la página de
-- detalle de cada receta.
alter table public.nutricion_recetas
  add column video_url text
  check (video_url is null or video_url ~ '^https?://');

-- guardar_nutricion_receta cambia de firma (se agrega p_video_url): hay que
-- borrar la versión vieja antes de crear la nueva, porque CREATE OR REPLACE
-- no permite cambiar la lista de parámetros de una función existente (crearía
-- un overload aparte en vez de reemplazarla).
drop function if exists public.guardar_nutricion_receta(
  uuid, boolean, text, text, text, text, text, uuid[], uuid[], uuid[], jsonb, jsonb
);

create function public.guardar_nutricion_receta(
  p_id uuid,
  p_es_nueva boolean,
  p_slug text,
  p_nombre text,
  p_descripcion text,
  p_imagen_path text,
  p_video_url text,
  p_estado text,
  p_objetivo_ids uuid[],
  p_categoria_ids uuid[],
  p_etiqueta_ids uuid[],
  p_ingredientes jsonb,
  p_pasos jsonb
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.nutricion_es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if p_es_nueva then
    insert into public.nutricion_recetas
      (id, slug, nombre, descripcion, imagen_path, video_url, estado)
    values
      (p_id, p_slug, btrim(p_nombre), btrim(p_descripcion), p_imagen_path, p_video_url, p_estado);
  else
    update public.nutricion_recetas
    set nombre = btrim(p_nombre),
        descripcion = btrim(p_descripcion),
        imagen_path = p_imagen_path,
        video_url = p_video_url,
        estado = p_estado,
        updated_at = now()
    where id = p_id;
    if not found then
      raise exception 'Receta inexistente' using errcode = 'P0002';
    end if;
  end if;

  delete from public.nutricion_receta_objetivos where receta_id = p_id;
  insert into public.nutricion_receta_objetivos (receta_id, objetivo_id)
    select p_id, item.id from unnest(p_objetivo_ids) as item(id);

  delete from public.nutricion_receta_categorias where receta_id = p_id;
  insert into public.nutricion_receta_categorias (receta_id, categoria_id)
    select p_id, item.id from unnest(p_categoria_ids) as item(id);

  delete from public.nutricion_receta_etiquetas where receta_id = p_id;
  insert into public.nutricion_receta_etiquetas (receta_id, etiqueta_id)
    select p_id, item.id from unnest(p_etiqueta_ids) as item(id);

  delete from public.nutricion_ingredientes where receta_id = p_id;
  insert into public.nutricion_ingredientes (receta_id, nombre, orden)
    select p_id, btrim(value), ordinality::smallint
    from jsonb_array_elements_text(p_ingredientes) with ordinality
    where length(btrim(value)) > 0;

  delete from public.nutricion_pasos where receta_id = p_id;
  insert into public.nutricion_pasos (receta_id, descripcion, orden)
    select p_id, btrim(value), ordinality::smallint
    from jsonb_array_elements_text(p_pasos) with ordinality
    where length(btrim(value)) > 0;

  return p_id;
end;
$$;

revoke all on function public.guardar_nutricion_receta(
  uuid, boolean, text, text, text, text, text, text, uuid[], uuid[], uuid[], jsonb, jsonb
) from public, anon;
grant execute on function public.guardar_nutricion_receta(
  uuid, boolean, text, text, text, text, text, text, uuid[], uuid[], uuid[], jsonb, jsonb
) to authenticated;
