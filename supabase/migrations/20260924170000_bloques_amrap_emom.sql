-- Bloques AMRAP y EMOM (2026-09-24). Ver
-- docs/superpowers/specs/2026-09-24-bloques-amrap-emom-design.md.
--
-- La modalidad es un atributo del BLOQUE, no un sistema aparte: los ejercicios
-- de un AMRAP/EMOM siguen siendo rutina_ejercicios de la biblioteca de
-- siempre, y el resultado se guarda en la misma sesión del día.
--
-- Todo aditivo: columnas con default (Postgres 11+ no reescribe la tabla) y
-- una tabla nueva. Las filas existentes quedan en 'normal' con los parámetros
-- en null, que es exactamente el comportamiento de hoy.

-- 1. Modalidad del bloque, en el plan y en las dos plantillas ----------------

alter table public.rutina_bloques
  add column modalidad text not null default 'normal',
  add column duracion_segundos integer,
  add column vueltas smallint,
  add constraint rutina_bloques_modalidad_check check (modalidad in ('normal', 'amrap', 'emom')),
  -- AMRAP usa duracion_segundos; EMOM usa vueltas (su duración sale de
  -- minutos del ciclo × vueltas); normal no usa ninguno.
  add constraint rutina_bloques_parametros_modalidad_check check (
    (modalidad = 'normal' and duracion_segundos is null and vueltas is null)
    or (modalidad = 'amrap' and duracion_segundos between 60 and 5400 and vueltas is null)
    or (modalidad = 'emom' and vueltas between 1 and 60 and duracion_segundos is null)
  );

alter table public.plantilla_dia_bloques
  add column modalidad text not null default 'normal',
  add column duracion_segundos integer,
  add column vueltas smallint,
  add constraint plantilla_dia_bloques_modalidad_check check (modalidad in ('normal', 'amrap', 'emom')),
  add constraint plantilla_dia_bloques_parametros_modalidad_check check (
    (modalidad = 'normal' and duracion_segundos is null and vueltas is null)
    or (modalidad = 'amrap' and duracion_segundos between 60 and 5400 and vueltas is null)
    or (modalidad = 'emom' and vueltas between 1 and 60 and duracion_segundos is null)
  );

-- `plantillas` es la plantilla de UN bloque (nombre + ejercicios).
alter table public.plantillas
  add column modalidad text not null default 'normal',
  add column duracion_segundos integer,
  add column vueltas smallint,
  add constraint plantillas_modalidad_check check (modalidad in ('normal', 'amrap', 'emom')),
  add constraint plantillas_parametros_modalidad_check check (
    (modalidad = 'normal' and duracion_segundos is null and vueltas is null)
    or (modalidad = 'amrap' and duracion_segundos between 60 and 5400 and vueltas is null)
    or (modalidad = 'emom' and vueltas between 1 and 60 and duracion_segundos is null)
  );

-- 2. Resultados de los bloques cronometrados ---------------------------------
--
-- Cuelga de `sesiones` (la misma sesión del día, no un historial aparte) y
-- guarda una COPIA de lo que se ejecutó (`configuracion`: ejercicios, reps,
-- minuto de cada uno), igual que sesion_ejercicios copia por_lado/tipo_medida:
-- así un resultado viejo se sigue entendiendo aunque el profe después edite o
-- borre el bloque original. `rutina_bloque_id` queda en null en ese caso.
--
-- `firma` identifica "el mismo bloque" entre semanas distintas (duplicar un
-- día crea bloques con otro id), para comparar ejecuciones más adelante. Ver
-- firmaBloque en lib/bloques-cronometrados.ts.

create table public.sesion_bloques (
  id                  uuid primary key default gen_random_uuid(),
  sesion_id           uuid not null references public.sesiones(id) on delete cascade,
  rutina_bloque_id    uuid references public.rutina_bloques(id) on delete set null,
  nombre              text not null check (length(btrim(nombre)) > 0),
  orden               smallint not null default 0,
  modalidad           text not null check (modalidad in ('amrap', 'emom')),
  -- Duración total ejecutada (en EMOM, minutos del ciclo × vueltas).
  duracion_segundos   integer not null check (duracion_segundos between 60 and 5400),
  vueltas             smallint check (vueltas between 1 and 60),
  configuracion       jsonb not null check (jsonb_typeof(configuracion) = 'array'),
  firma               text not null,
  rondas              smallint check (rondas between 0 and 999),
  reps_extra          smallint check (reps_extra between 0 and 9999),
  minutos_completados smallint check (minutos_completados >= 0),
  rpe                 smallint check (rpe between 1 and 10),
  comentario          text check (comentario is null or length(comentario) <= 1000),
  created_at          timestamptz not null default now(),
  -- AMRAP registra rondas + reps extra; EMOM, minutos completados.
  constraint sesion_bloques_resultado_check check (
    (modalidad = 'amrap' and rondas is not null and reps_extra is not null
       and minutos_completados is null and vueltas is null)
    or (modalidad = 'emom' and minutos_completados is not null and vueltas is not null
       and rondas is null and reps_extra is null
       and minutos_completados * 60 <= duracion_segundos)
  ),
  -- Un resultado por bloque del plan dentro de una sesión.
  constraint sesion_bloques_sesion_bloque_key unique (sesion_id, rutina_bloque_id)
);

create index sesion_bloques_sesion_idx on public.sesion_bloques (sesion_id);
-- Para comparar ejecuciones del mismo bloque en el tiempo.
create index sesion_bloques_firma_idx on public.sesion_bloques (firma);

alter table public.sesion_bloques enable row level security;

-- Mismo criterio que sesion_ejercicios: el alumno maneja lo que cuelga de sus
-- propias sesiones. El admin lee con la service role (bypassa RLS).
create policy "alumno gestiona bloques de sus sesiones"
  on public.sesion_bloques for all to authenticated
  using (exists (select 1 from public.sesiones s where s.id = sesion_bloques.sesion_id and s.alumno_id = (select auth.uid())))
  with check (exists (select 1 from public.sesiones s where s.id = sesion_bloques.sesion_id and s.alumno_id = (select auth.uid())));

-- 3. guardar_rutina_dia con modalidad ----------------------------------------
--
-- Mismo guardado por diferencia de siempre, más:
--  - lee `modalidad`, `duracionSegundos` y `vueltas` de cada bloque;
--  - si un bloque YA EXISTENTE llega sin la clave `modalidad` (un cliente
--    viejo, ej. el admin de producción antes del merge), conserva lo que el
--    bloque tenía en vez de pisarlo con 'normal';
--  - en bloques cronometrados cada ejercicio es una sola serie con un solo
--    valor, sin "al fallo"; en AMRAP no hay agrupados (en EMOM el agrupado
--    significa "mismo minuto");
--  - valida duración/vueltas y el tope de 90 minutos del EMOM.

create or replace function public.guardar_rutina_dia(p_alumno_id uuid, p_dia_id uuid, p_bloques jsonb)
 returns jsonb
 language plpgsql
 set search_path to 'public'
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

    -- Modalidad efectiva: la del payload, o la que ya tenía el bloque si el
    -- cliente no la manda (o 'normal' si el bloque es nuevo).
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
      -- Los campos nuevos llegan con default para que un cliente viejo
      -- (que todavía no los manda) siga guardando exactamente como antes.
      v_unidad_tiempo := coalesce(nullif(v_ejercicio->>'unidadTiempo', ''), 'segundos');
      v_sin_peso     := coalesce((v_ejercicio->>'sinPeso')::boolean, false);
      v_al_fallo     := coalesce((v_ejercicio->>'alFallo')::boolean, false);
      v_agrupado     := coalesce((v_ejercicio->>'agrupadoConAnterior')::boolean, false);

      -- El primero de un bloque nunca puede estar agrupado con el anterior:
      -- no hay anterior. Puede llegar en true si el profe arrastró una
      -- tarjeta agrupada al principio del bloque.
      if v_orden_ejercicio = 1 then
        v_agrupado := false;
      end if;

      if v_series is null or v_series <= 0 or v_repeticiones is null or v_repeticiones !~ '^[0-9]+(-[0-9]+)*$' then
        raise exception 'Series y repeticiones tienen que ser válidas.';
      end if;

      -- Bloque cronometrado: una sola serie con un solo valor, sin "al fallo".
      -- En AMRAP no hay agrupados; en EMOM el agrupado es "mismo minuto".
      if v_modalidad <> 'normal' then
        v_series       := 1;
        v_repeticiones := split_part(v_repeticiones, '-', 1);
        v_al_fallo     := false;
        if v_modalidad = 'amrap' then
          v_agrupado := false;
        end if;
      end if;
      if not v_agrupado then
        v_minutos_ciclo := v_minutos_ciclo + 1;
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
          (alumno_id, bloque_id, ejercicio_id, series, repeticiones, observaciones, orden, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior)
        values
          (p_alumno_id, v_bloque_id, (v_ejercicio->>'ejercicioId')::uuid,
           v_series, v_repeticiones, v_observaciones, v_orden_ejercicio, v_por_lado, v_tipo_medida, v_unidad_tiempo, v_sin_peso, v_al_fallo, v_agrupado)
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
                        'agrupadoConAnterior', re.agrupado_con_anterior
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
