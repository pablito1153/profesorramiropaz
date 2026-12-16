-- Borrar una semana entera (con sus días) y correr las siguientes para que la
-- numeración no quede con huecos: borrar la 3 de {1,2,3,4,5} deja {1,2,3,4},
-- no {1,2,4,5}. Pedido del profe (2026-12-16).
--
-- Los días se llevan puestos bloques, ejercicios y la sesión del alumno por
-- ON DELETE CASCADE. Nada más está atado al número de semana: sesiones,
-- conversaciones y notificaciones apuntan al id del día.
--
-- Va en una función y no en updates sueltos desde Node por lo mismo que
-- mover_dia: los índices únicos (alumno_id, numero_semana[, numero_dia]) no son
-- deferrables, así que correr las semanas exige aparcarlas primero, y eso sólo
-- es seguro dentro de una transacción. Sólo toca el período vigente: los días
-- archivados tienen su propio índice y las semanas archivadas no tienen fila
-- en entrenamiento_semanas.
--
-- Mismos permisos que mover_dia (ver 20260930143000_endurecer_seguridad_y_rendimiento.sql):
-- SECURITY INVOKER, search_path fijo y ejecutable sólo por service_role.

begin;

create or replace function public.eliminar_semana(p_alumno_id uuid, p_numero_semana integer)
 returns void
 language plpgsql
 security invoker
 set search_path to pg_catalog, public
as $function$
declare
  -- smallint llega hasta 32767: alcanza para aparcar cualquier semana real.
  v_aparcado_base constant int := 30000;
begin
  perform 1
  from entrenamiento_semanas
  where alumno_id = p_alumno_id
  for update;

  perform 1
  from entrenamiento_dias
  where alumno_id = p_alumno_id and periodo_archivado_id is null
  for update;

  if not exists (
    select 1 from entrenamiento_semanas
    where alumno_id = p_alumno_id and numero_semana = p_numero_semana
  ) then
    raise exception 'SEMANA_INEXISTENTE';
  end if;

  delete from entrenamiento_dias
  where alumno_id = p_alumno_id
    and periodo_archivado_id is null
    and numero_semana = p_numero_semana;

  delete from entrenamiento_semanas
  where alumno_id = p_alumno_id and numero_semana = p_numero_semana;

  -- Fase 1: aparcar las semanas siguientes lejos de cualquier número real.
  update entrenamiento_semanas
  set numero_semana = v_aparcado_base + numero_semana
  where alumno_id = p_alumno_id and numero_semana > p_numero_semana;

  update entrenamiento_dias
  set numero_semana = v_aparcado_base + numero_semana
  where alumno_id = p_alumno_id
    and periodo_archivado_id is null
    and numero_semana > p_numero_semana;

  -- Fase 2: bajarlas una posición. Nada quedó entre la semana borrada y el
  -- aparcadero, así que ninguna asignación puede chocar.
  update entrenamiento_semanas
  set numero_semana = numero_semana - v_aparcado_base - 1
  where alumno_id = p_alumno_id and numero_semana > v_aparcado_base;

  update entrenamiento_dias
  set numero_semana = numero_semana - v_aparcado_base - 1
  where alumno_id = p_alumno_id
    and periodo_archivado_id is null
    and numero_semana > v_aparcado_base;
end;
$function$;

revoke all on function public.eliminar_semana(uuid, integer) from public, anon, authenticated;
grant execute on function public.eliminar_semana(uuid, integer) to service_role;

commit;
