-- Comentario fijo por ejercicio del catálogo: el profe lo carga una vez desde
-- la planilla de ejercicios, y se copia a `rutina_ejercicios.observaciones`
-- cada vez que se agrega ese ejercicio a un día nuevo. Es una COPIA, no una
-- referencia: editar la observación de una rutina puntual nunca toca esta
-- columna, y viceversa.
alter table public.ejercicios
  add column comentario_default text;

-- Se recrean (no CREATE OR REPLACE) porque cambia la lista de columnas de
-- salida, algo que Postgres no permite pisar en el mismo nombre de función.
drop function if exists public.ejercicios_recientes(integer);
drop function if exists public.ejercicios_entrenados_alumno(uuid, integer);

create function public.ejercicios_recientes(p_limit integer default 15)
returns table(id uuid, nombre text, categoria text, favorito boolean, comentario_default text)
language sql
stable
set search_path to 'public'
as $function$
  select e.id, e.nombre, e.categoria, e.favorito, e.comentario_default
  from public.ejercicios e
  join (
    select ejercicio_id, max(created_at) as ultima_vez
    from public.rutina_ejercicios
    group by ejercicio_id
    order by ultima_vez desc
    limit p_limit
  ) r on r.ejercicio_id = e.id
  order by r.ultima_vez desc;
$function$;

create function public.ejercicios_entrenados_alumno(p_alumno_id uuid, p_limit integer default 15)
returns table(id uuid, nombre text, categoria text, favorito boolean, comentario_default text)
language sql
stable
set search_path to 'public'
as $function$
  select e.id, e.nombre, e.categoria, e.favorito, e.comentario_default
  from public.ejercicios e
  join (
    select ejercicio_id, max(created_at) as ultima_vez
    from public.rutina_ejercicios
    where alumno_id = p_alumno_id
    group by ejercicio_id
    order by ultima_vez desc
    limit p_limit
  ) r on r.ejercicio_id = e.id
  order by r.ultima_vez desc;
$function$;
