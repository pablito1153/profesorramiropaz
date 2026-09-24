-- Cantidad y unidad opcionales para cada ingrediente de receta, pensadas
-- para 1 porción. Con esto "Mis comidas" puede sumar los ingredientes de
-- las comidas planificadas del día, la semana o el mes.
--
-- Las dos columnas son nullable: los ingredientes que ya existen quedan con
-- sólo el nombre (igual que antes) hasta que el admin edite la receta, y
-- "Sal" sin cantidad sigue siendo válido. Reglas:
--   - sin cantidad ni unidad → válido.
--   - 'a_gusto' → nunca lleva cantidad.
--   - cualquier otra unidad → lleva cantidad.
--   - cantidad sin unidad → inválido.
alter table public.nutricion_ingredientes
  add column cantidad numeric(10, 2) check (cantidad is null or cantidad > 0),
  add column unidad text check (
    unidad is null
    or unidad in ('g', 'kg', 'ml', 'l', 'unidad', 'cda', 'cdita', 'taza', 'pizca', 'a_gusto')
  ),
  add constraint nutricion_ingredientes_cantidad_consistente check (
    (unidad is null and cantidad is null)
    or (unidad = 'a_gusto' and cantidad is null)
    -- `unidad is not null` explícito: con unidad NULL, `unidad <> 'a_gusto'`
    -- da NULL y un CHECK que da NULL se considera cumplido.
    or (unidad is not null and unidad <> 'a_gusto' and cantidad is not null)
  );

-- Misma firma que la versión de 20260914160255 (por eso alcanza con
-- CREATE OR REPLACE, sin drop): sólo cambia cómo se lee `p_ingredientes`.
-- Cada elemento puede ser un texto (formato viejo: sólo el nombre) o un
-- objeto {nombre, cantidad, unidad}. Aceptar los dos deja que la migración
-- entre antes que el deploy del código nuevo sin romper el guardado de
-- recetas desde la versión que ya está en producción.
create or replace function public.guardar_nutricion_receta(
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
  insert into public.nutricion_ingredientes (receta_id, nombre, cantidad, unidad, orden)
    select p_id, btrim(item.nombre), item.cantidad, item.unidad,
           row_number() over (order by item.posicion)::smallint
    from (
      select
        case jsonb_typeof(elemento)
          when 'string' then elemento #>> '{}'
          else elemento ->> 'nombre'
        end as nombre,
        case jsonb_typeof(elemento)
          when 'object' then nullif(elemento ->> 'cantidad', '')::numeric
        end as cantidad,
        case jsonb_typeof(elemento)
          when 'object' then nullif(elemento ->> 'unidad', '')
        end as unidad,
        posicion
      from jsonb_array_elements(p_ingredientes) with ordinality as lista(elemento, posicion)
    ) as item
    where length(btrim(coalesce(item.nombre, ''))) > 0;

  delete from public.nutricion_pasos where receta_id = p_id;
  insert into public.nutricion_pasos (receta_id, descripcion, orden)
    select p_id, btrim(value), ordinality::smallint
    from jsonb_array_elements_text(p_pasos) with ordinality
    where length(btrim(value)) > 0;

  return p_id;
end;
$$;
