-- Dos ejercicios en la misma serie (pedido del profe, 2026-12-28).
-- "10 bolitas y, sin parar, 10 crunch": un grupo cuyos ejercicios se hacen
-- seguidos dentro de cada serie. El alumno ve una sola tarjeta, marca la serie
-- una vez y recién ahí descansa.
--
-- * rutina_ejercicios.seguido_con_anterior: va pegado al anterior del grupo.
--   Sólo vale junto con agrupado_con_anterior; suelto o en AMRAP/EMOM el
--   guardado lo apaga.
-- * plantilla_ejercicios / plantilla_dia_ejercicios: la misma columna, así las
--   plantillas lo conservan.
--
-- Lo que registra el alumno no cambia: cada ejercicio se guarda por separado.
--
-- Aditiva y compatible con el código anterior: las filas viejas quedan en false
-- y guardar_rutina_dia conserva el valor si el cliente no manda la clave. Se
-- mantienen SECURITY INVOKER y el search_path (create or replace conserva los
-- permisos de ejecución).

begin;

alter table public.rutina_ejercicios
  add column if not exists seguido_con_anterior boolean not null default false;

alter table public.plantilla_ejercicios
  add column if not exists seguido_con_anterior boolean not null default false;

alter table public.plantilla_dia_ejercicios
  add column if not exists seguido_con_anterior boolean not null default false;

create or replace function public.guardar_rutina_dia(p_alumno_id uuid, p_dia_id uuid, p_bloques jsonb)
 returns jsonb
 language plpgsql
 security invoker
 set search_path to pg_catalog, public
as $function$
declare
  v_bloque            jsonb;
  v_ejercicio         jsonb;
  v_bloque_id         uuid;
  v_rutina_ejercicio  uuid;
  v_orden_bloque      smallint := 0;
  v_orden_ejercicio   smallint := 0;
  v_bloques_vivos     uuid[] := '{}';
  v_ejercicios_vivos  uuid[] := '{}';
  v_nombre            text;
  v_modalidad         text;
  v_duracion          integer;
  v_vueltas           smallint;
  v_minutos_ciclo     integer;
  v_series            smallint;
  v_repeticiones      text;
  v_observaciones     text;
  v_por_lado          boolean;
  v_tipo_medida       text;
  v_unidad_tiempo     text;
  v_sin_peso          boolean;
  v_al_fallo          boolean;
  v_agrupado          boolean;
  v_seguido           boolean;
  v_descanso          smallint;
  v_progresion        smallint;
  v_bajadas           text;
  v_resultado         jsonb;
begin
  if p_alumno_id is null or p_dia_id is null then
    raise exception 'Faltan alumno o día.';
  end if;
  if jsonb_typeof(p_bloques) <> 'array' then
    raise exception 'El borrador tiene que ser un array de bloques.';
  end if;

  if not exists (select 1 from entrenamiento_dias where id = p_dia_id and alumno_id = p_alumno_id) then
    raise exception 'Ese día no pertenece a este alumno.';
  end if;
  if exists (select 1 from sesiones where dia_id = p_dia_id) then
    raise exception 'Este día ya fue completado y no se puede editar.';
  end if;

  for v_bloque in select value from jsonb_array_elements(p_bloques)
  loop
    v_orden_bloque := v_orden_bloque + 1;
    v_nombre := coalesce(nullif(btrim(v_bloque->>'nombre'), ''), 'Bloque ' || v_orden_bloque);

    if v_bloque ? 'modalidad' then
      v_modalidad := coalesce(nullif(v_bloque->>'modalidad', ''), 'normal');
      v_duracion  := nullif(v_bloque->>'duracionSegundos', '')::integer;
      v_vueltas   := nullif(v_bloque->>'vueltas', '')::smallint;
    elsif v_bloque->>'id' is not null then
      select rb.modalidad, rb.duracion_segundos, rb.vueltas
        into v_modalidad, v_duracion, v_vueltas
        from rutina_bloques rb
       where rb.id = (v_bloque->>'id')::uuid and rb.alumno_id = p_alumno_id and rb.dia_id = p_dia_id;
      v_modalidad := coalesce(v_modalidad, 'normal');
    else
      v_modalidad := 'normal';
      v_duracion  := null;
      v_vueltas   := null;
    end if;

    if v_modalidad not in ('normal', 'amrap', 'emom') then
      raise exception 'Modalidad de bloque inválida.';
    end if;
    if v_modalidad = 'normal' then
      v_duracion := null;
      v_vueltas  := null;
    elsif v_modalidad = 'amrap' then
      v_vueltas := null;
      if v_duracion is null or v_duracion < 60 or v_duracion > 5400 then
        raise exception 'La duración del AMRAP tiene que estar entre 1 y 90 minutos.';
      end if;
    else
      v_duracion := null;
      if v_vueltas is null or v_vueltas < 1 or v_vueltas > 60 then
        raise exception 'Las vueltas del EMOM tienen que estar entre 1 y 60.';
      end if;
    end if;

    if v_bloque->>'id' is null then
      insert into rutina_bloques (alumno_id, dia_id, nombre, orden, modalidad, duracion_segundos, vueltas)
      values (p_alumno_id, p_dia_id, v_nombre, v_orden_bloque, v_modalidad, v_duracion, v_vueltas)
      returning id into v_bloque_id;
    else
      v_bloque_id := (v_bloque->>'id')::uuid;
      update rutina_bloques
         set nombre            = v_nombre,
             orden             = v_orden_bloque,
             modalidad         = v_modalidad,
             duracion_segundos = v_duracion,
             vueltas           = v_vueltas
       where id = v_bloque_id
         and alumno_id = p_alumno_id
         and dia_id = p_dia_id;
      if not found then
        raise exception 'El bloque % no pertenece a este alumno en este día.', v_bloque_id;
      end if;
    end if;

    v_bloques_vivos := v_bloques_vivos || v_bloque_id;

    v_orden_ejercicio := 0;
    v_minutos_ciclo := 0;
    for v_ejercicio in
      select value from jsonb_array_elements(coalesce(v_bloque->'ejercicios', '[]'::jsonb))
    loop
      v_orden_ejercicio := v_orden_ejercicio + 1;

      v_series       := (v_ejercicio->>'series')::smallint;
      v_repeticiones := v_ejercicio->>'repeticiones';
      v_observaciones := nullif(btrim(coalesce(v_ejercicio->>'observaciones', '')), '');
      v_por_lado     := coalesce((v_ejercicio->>'porLado')::boolean, false);
      v_tipo_medida  := coalesce(nullif(v_ejercicio->>'tipoMedida', ''), 'repeticiones');
      v_unidad_tiempo := coalesce(nullif(v_ejercicio->>'unidadTiempo', ''), 'segundos');
      v_sin_peso     := coalesce((v_ejercicio->>'sinPeso')::boolean, false);
      v_al_fallo     := coalesce((v_ejercicio->>'alFallo')::boolean, false);
      v_agrupado     := coalesce((v_ejercicio->>'agrupadoConAnterior')::boolean, false);

      -- Descanso: la clave manda (null = default); sin la clave, un ejercicio
      -- existente conserva el suyo (cliente viejo) y uno nuevo queda en default.
      if v_ejercicio ? 'descansoSegundos' then
        v_descanso := nullif(v_ejercicio->>'descansoSegundos', '')::smallint;
      elsif v_ejercicio->>'id' is not null then
        v_descanso := null;
        select re.descanso_segundos into v_descanso
          from rutina_ejercicios re
         where re.id = (v_ejercicio->>'id')::uuid and re.alumno_id = p_alumno_id;
      else
        v_descanso := null;
      end if;

      -- Progresión semanal: igual que el descanso, la clave manda y sin ella
      -- un ejercicio existente conserva la suya (cliente viejo).
      if v_ejercicio ? 'progresionSemanal' then
        v_progresion := coalesce(nullif(v_ejercicio->>'progresionSemanal', '')::smallint, 0);
      elsif v_ejercicio->>'id' is not null then
        v_progresion := 0;
        select re.progresion_semanal into v_progresion
          from rutina_ejercicios re
         where re.id = (v_ejercicio->>'id')::uuid and re.alumno_id = p_alumno_id;
        v_progresion := coalesce(v_progresion, 0);
      else
        v_progresion := 0;
      end if;

      -- Drop set: igual que el descanso, la clave manda (null o vacío = no es
      -- drop set) y sin ella un ejercicio existente conserva el suyo.
      if v_ejercicio ? 'bajadas' then
        v_bajadas := nullif(btrim(coalesce(v_ejercicio->>'bajadas', '')), '');
      elsif v_ejercicio->>'id' is not null then
        v_bajadas := null;
        select re.bajadas into v_bajadas
          from rutina_ejercicios re
         where re.id = (v_ejercicio->>'id')::uuid and re.alumno_id = p_alumno_id;
      else
        v_bajadas := null;
      end if;

      -- Seguido, sin parar: igual que el descanso, la clave manda y sin ella
      -- un ejercicio existente conserva el suyo (cliente viejo).
      if v_ejercicio ? 'seguidoConAnterior' then
        v_seguido := coalesce((v_ejercicio->>'seguidoConAnterior')::boolean, false);
      elsif v_ejercicio->>'id' is not null then
        v_seguido := false;
        select re.seguido_con_anterior into v_seguido
          from rutina_ejercicios re
         where re.id = (v_ejercicio->>'id')::uuid and re.alumno_id = p_alumno_id;
        v_seguido := coalesce(v_seguido, false);
      else
        v_seguido := false;
      end if;

      if v_orden_ejercicio = 1 then
        v_agrupado := false;
      end if;

      if v_series is null or v_series <= 0 or v_repeticiones is null or v_repeticiones !~ '^[0-9]+(-[0-9]+)*$' then
        raise exception 'Series y repeticiones tienen que ser válidas.';
      end if;

      if v_modalidad <> 'normal' then
        v_series       := 1;
        v_repeticiones := split_part(v_repeticiones, '-', 1);
        v_al_fallo     := false;
        v_descanso     := null;
        v_progresion   := 0;
        v_bajadas      := null;
        if v_modalidad = 'amrap' then
          v_agrupado := false;
        end if;
        v_seguido      := false;
      end if;
      -- Sólo tiene sentido dentro de un grupo.
      if not v_agrupado then
        v_seguido := false;
      end if;

      if v_bajadas is not null then
        if v_bajadas !~ '^[1-9][0-9]*(-[1-9][0-9]*){1,5}$' then
          raise exception 'Un drop set tiene que tener entre 2 y 6 bajadas, cada una con al menos 1 repetición.';
        end if;
        if v_tipo_medida = 'tiempo' then
          raise exception 'Un drop set va por repeticiones, no por tiempo.';
        end if;
        -- Las bajadas son justamente de peso, y la progresión semanal no las toca.
        v_sin_peso   := false;
        v_progresion := 0;
      end if;
      if not v_agrupado then
        v_minutos_ciclo := v_minutos_ciclo + 1;
      end if;

      if v_progresion < -2 or v_progresion > 2 then
        raise exception 'La progresión semanal tiene que estar entre -2 y +2.';
      end if;
      if v_descanso is not null and (v_descanso < 15 or v_descanso > 600) then
        raise exception 'El descanso tiene que estar entre 15 segundos y 10 minutos.';
      end if;
      if v_repeticiones like '%-%' and array_length(string_to_array(v_repeticiones, '-'), 1) <> v_series then
        raise exception 'La cantidad de repeticiones por serie tiene que coincidir con las series.';
      end if;
      if v_tipo_medida not in ('repeticiones', 'tiempo') then
        raise exception 'Tipo de medida inválido.';
      end if;
      if v_unidad_tiempo not in ('segundos', 'minutos') then
        raise exception 'Unidad de tiempo inválida.';
      end if;
      if v_ejercicio->>'ejercicioId' is null then
        raise exception 'Falta el ejercicio en una de las tarjetas.';
      end if;

      if v_ejercicio->>'id' is null then
        insert into rutina_ejercicios
          (alumno_id, bloque_id, ejercicio_id, series, repeticiones, observaciones, orden, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior, seguido_con_anterior, descanso_segundos, progresion_semanal, bajadas)
        values
          (p_alumno_id, v_bloque_id, (v_ejercicio->>'ejercicioId')::uuid,
           v_series, v_repeticiones, v_observaciones, v_orden_ejercicio, v_por_lado, v_tipo_medida, v_unidad_tiempo, v_sin_peso, v_al_fallo, v_agrupado, v_seguido, v_descanso, v_progresion, v_bajadas)
        returning id into v_rutina_ejercicio;
      else
        v_rutina_ejercicio := (v_ejercicio->>'id')::uuid;
        update rutina_ejercicios
           set bloque_id     = v_bloque_id,
               ejercicio_id  = (v_ejercicio->>'ejercicioId')::uuid,
               series        = v_series,
               repeticiones  = v_repeticiones,
               observaciones = v_observaciones,
               orden         = v_orden_ejercicio,
               por_lado      = v_por_lado,
               tipo_medida   = v_tipo_medida,
               unidad_tiempo = v_unidad_tiempo,
               sin_peso      = v_sin_peso,
               al_fallo      = v_al_fallo,
               agrupado_con_anterior = v_agrupado,
               seguido_con_anterior = v_seguido,
               descanso_segundos = v_descanso,
               progresion_semanal = v_progresion,
               bajadas       = v_bajadas,
               alumno_id     = p_alumno_id
         where id = v_rutina_ejercicio
           and alumno_id = p_alumno_id
           and bloque_id in (select id from rutina_bloques where dia_id = p_dia_id);
        if not found then
          raise exception 'El ejercicio % no pertenece a este alumno en este día.', v_rutina_ejercicio;
        end if;
      end if;

      v_ejercicios_vivos := v_ejercicios_vivos || v_rutina_ejercicio;
    end loop;

    if v_modalidad <> 'normal' and v_orden_ejercicio = 0 then
      raise exception 'Un % necesita al menos un ejercicio.', upper(v_modalidad);
    end if;
    if v_modalidad = 'emom' and v_minutos_ciclo * v_vueltas * 60 > 5400 then
      raise exception 'El EMOM no puede durar más de 90 minutos.';
    end if;
  end loop;

  delete from rutina_ejercicios
   where alumno_id = p_alumno_id
     and bloque_id in (select id from rutina_bloques where dia_id = p_dia_id)
     and not (id = any(v_ejercicios_vivos));

  delete from rutina_bloques
   where alumno_id = p_alumno_id
     and dia_id = p_dia_id
     and not (id = any(v_bloques_vivos));

  select coalesce(jsonb_agg(b order by b.orden), '[]'::jsonb)
    into v_resultado
  from (
    select rb.id,
           rb.nombre,
           rb.orden,
           rb.modalidad,
           rb.duracion_segundos as "duracionSegundos",
           rb.vueltas,
           coalesce((
             select jsonb_agg(
                      jsonb_build_object(
                        'id', re.id,
                        'ejercicioId', re.ejercicio_id,
                        'nombre', e.nombre,
                        'series', re.series,
                        'repeticiones', re.repeticiones,
                        'orden', re.orden,
                        'observaciones', re.observaciones,
                        'porLado', re.por_lado,
                        'tipoMedida', re.tipo_medida,
                        'unidadTiempo', re.unidad_tiempo,
                        'sinPeso', re.sin_peso,
                        'alFallo', re.al_fallo,
                        'agrupadoConAnterior', re.agrupado_con_anterior,
                        'seguidoConAnterior', re.seguido_con_anterior,
                        'descansoSegundos', re.descanso_segundos,
                        'progresionSemanal', re.progresion_semanal,
                        'bajadas', re.bajadas
                      ) order by re.orden
                    )
             from rutina_ejercicios re
             join ejercicios e on e.id = re.ejercicio_id
             where re.bloque_id = rb.id
           ), '[]'::jsonb) as ejercicios
    from rutina_bloques rb
    where rb.alumno_id = p_alumno_id
      and rb.dia_id = p_dia_id
  ) b;

  return v_resultado;
end;
$function$;

commit;
