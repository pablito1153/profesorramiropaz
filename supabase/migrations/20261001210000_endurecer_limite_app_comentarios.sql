-- Endurece el trigger de límite de ritmo de app_comentarios (revisión final).
--
-- El alumno tiene permiso de INSERT sobre la tabla y puede insertar directo con
-- su sesión, mandando él mismo las columnas. Si mandaba `created_at` con una
-- fecha vieja, el límite de un mensaje cada 15 segundos no veía sus mensajes
-- como recientes y se lo salteaba; si mandaba `estado = 'descartado'`, el
-- mensaje nacía fuera de la bandeja de "Nuevos". Ahora el trigger pisa las dos
-- columnas en cada insert: la fecha la pone el servidor y el estado inicial es
-- siempre 'nuevo'. El profe cambia el estado después con UPDATE, que este
-- trigger (BEFORE INSERT) no toca.
--
-- `create or replace` conserva el revoke de execute que ya tiene la función.

create or replace function public.app_comentarios_limitar_ritmo()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.alumno_id::text, 0));

  if exists (
    select 1 from public.app_comentarios
    where alumno_id = new.alumno_id
      and created_at > now() - interval '15 seconds'
  ) then
    raise exception 'ritmo_limitado' using errcode = 'P0001';
  end if;

  new.created_at := now();
  new.estado := 'nuevo';
  return new;
end
$$;
