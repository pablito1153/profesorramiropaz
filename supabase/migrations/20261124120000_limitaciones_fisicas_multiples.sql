-- El cuestionario deja elegir varias limitaciones físicas (antes era una
-- sola). Columna nueva `limitaciones_fisicas` (lista), llenada con lo que
-- cada alumno ya había elegido.
--
-- Aditiva: `limitacion_fisica` (texto) sigue viva para que la app ya
-- desplegada no se rompa entre esta migración y el push. El código nuevo
-- escribe las dos (en la vieja, la primera de la lista). El trigger puente
-- cubre al código viejo: si escribe la columna vieja sin tocar la nueva,
-- copia el valor a la lista.
--
-- DEUDA: cuando el código nuevo esté en producción, una migración posterior
-- borra `limitacion_fisica`, su CHECK, el trigger y la función.

alter table public.alumno_perfiles add column limitaciones_fisicas text[];

update public.alumno_perfiles set limitaciones_fisicas = array[limitacion_fisica];

alter table public.alumno_perfiles alter column limitaciones_fisicas set not null;

alter table public.alumno_perfiles add constraint alumno_perfiles_limitaciones_fisicas_check check (
  cardinality(limitaciones_fisicas) >= 1
  and limitaciones_fisicas <@ array['ninguna', 'rigidez', 'articular', 'fatiga']::text[]
  -- "ninguna" va sola: no tiene sentido junto a una limitación.
  and (not ('ninguna' = any (limitaciones_fisicas)) or cardinality(limitaciones_fisicas) = 1)
);

create function public.puente_limitaciones_fisicas()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.limitaciones_fisicas is null then
      new.limitaciones_fisicas := array[new.limitacion_fisica];
    end if;
  elsif new.limitacion_fisica is distinct from old.limitacion_fisica
    and new.limitaciones_fisicas is not distinct from old.limitaciones_fisicas then
    new.limitaciones_fisicas := array[new.limitacion_fisica];
  end if;
  return new;
end;
$$;

revoke all on function public.puente_limitaciones_fisicas() from public, anon, authenticated;

create trigger puente_limitaciones_fisicas
  before insert or update on public.alumno_perfiles
  for each row
  execute function public.puente_limitaciones_fisicas();
