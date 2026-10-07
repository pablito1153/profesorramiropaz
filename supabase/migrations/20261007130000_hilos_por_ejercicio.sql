-- Hilos anclados a un ejercicio (parte A de
-- docs/superpowers/specs/2026-10-07-comunicacion-profe-alumno-design.md).
-- Aditiva: columnas nuevas y nulas en conversacion_mensajes, una función de envío
-- con parámetros opcionales (se reemplaza la firma vieja) y una función para
-- crear los mensajes iniciales de una sesión terminada.

alter table public.conversacion_mensajes
  -- Si el profe saca el ejercicio (o el bloque) de la rutina, el mensaje queda
  -- como del día en vez de borrarse.
  add column rutina_ejercicio_id uuid references public.rutina_ejercicios(id) on delete set null,
  add column rutina_bloque_id    uuid references public.rutina_bloques(id) on delete set null,
  add column peso_sugerido       numeric(6,2) check (peso_sugerido > 0),
  -- Ruta en el bucket privado `conversacion-videos` (parte E).
  add column video_path          text;

create index conversacion_mensajes_ejercicio_idx on public.conversacion_mensajes (rutina_ejercicio_id)
  where rutina_ejercicio_id is not null;
create index conversacion_mensajes_bloque_idx on public.conversacion_mensajes (rutina_bloque_id)
  where rutina_bloque_id is not null;

-- Ejercicio y bloque son excluyentes. Esto sí se puede exigir siempre (un
-- `set null` no lo rompe). Que el peso sea del profe y con ejercicio NO va como
-- CHECK: tras un `set null` la fila quedaría inválida y el borrado del
-- ejercicio fallaría; se valida al escribir, en enviar_mensaje_conversacion.
alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_un_ancla_check
  check (rutina_ejercicio_id is null or rutina_bloque_id is null);

-- El texto puede ser vacío solo si hay peso sugerido o video (la ficha rápida de
-- la parte B vive en la sesión, no en el mensaje). Sigue sin espacios sobrantes.
alter table public.conversacion_mensajes drop constraint conversacion_mensajes_texto_check;
alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_texto_check
  check (
    char_length(texto) <= 1000
    and texto = btrim(texto)
    and (char_length(texto) >= 1 or peso_sugerido is not null or video_path is not null)
  );

-- Firma nueva con parámetros opcionales: la vieja se borra para no dejar una
-- sobrecarga ambigua (PostgREST no sabría a cuál llamar).
drop function public.enviar_mensaje_conversacion(uuid, text, text);

create function public.enviar_mensaje_conversacion(
  p_dia_id uuid,
  p_texto text,
  p_como text,
  p_rutina_ejercicio_id uuid default null,
  p_rutina_bloque_id uuid default null,
  p_peso_sugerido numeric default null,
  p_video_path text default null
)
returns public.conversacion_mensajes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := btrim(coalesce(p_texto, ''));
  v_alumno public.alumnos;
  v_dia public.entrenamiento_dias;
  v_conversacion public.conversaciones;
  v_mensaje public.conversacion_mensajes;
  v_preview text;
  v_titulo text;
begin
  if char_length(v_texto) > 1000 then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;
  -- Vacío solo con peso o video.
  if char_length(v_texto) < 1 and p_peso_sugerido is null and p_video_path is null then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;
  if p_rutina_ejercicio_id is not null and p_rutina_bloque_id is not null then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  v_alumno := public.conversacion_verificar_acceso(p_dia_id, p_como, true);
  select * into v_dia from public.entrenamiento_dias where id = p_dia_id;

  -- El ancla tiene que ser de ESTE día.
  if p_rutina_ejercicio_id is not null and not exists (
    select 1
    from public.rutina_ejercicios re
    join public.rutina_bloques rb on rb.id = re.bloque_id
    where re.id = p_rutina_ejercicio_id and rb.dia_id = p_dia_id
  ) then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  if p_rutina_bloque_id is not null and not exists (
    select 1 from public.rutina_bloques rb where rb.id = p_rutina_bloque_id and rb.dia_id = p_dia_id
  ) then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;

  -- El peso lo sugiere solo el profe, sobre un ejercicio, y tiene que ser positivo.
  if p_peso_sugerido is not null and (
    p_como <> 'profe' or p_rutina_ejercicio_id is null or p_peso_sugerido <= 0 or p_peso_sugerido >= 10000
  ) then
    raise exception 'peso_invalido' using errcode = '22023';
  end if;
  -- El video lo manda solo el alumno, desde su carpeta del bucket.
  if p_video_path is not null and (
    p_como <> 'alumno' or p_video_path not like v_alumno.id::text || '/%.mp4' or char_length(p_video_path) > 200
  ) then
    raise exception 'video_invalido' using errcode = '22023';
  end if;

  -- Límite de ritmo, solo para el alumno: un mensaje cada 15 segundos
  -- (SEGUNDOS_ENTRE_MENSAJES en lib/conversaciones.ts). El lock hace que dos
  -- envíos simultáneos se turnen en vez de pasar los dos.
  if p_como = 'alumno' then
    perform pg_advisory_xact_lock(hashtextextended('conversacion-alumno:' || v_uid::text, 0));
    if exists (
      select 1 from public.conversacion_mensajes
      where alumno_id = v_uid and autor = 'alumno' and created_at > now() - interval '15 seconds'
    ) then
      raise exception 'ritmo_limitado' using errcode = 'P0001';
    end if;
  end if;

  -- Un día a la vez: descartar la vencida y crear la nueva no puede cruzarse
  -- con otro envío al mismo día.
  perform pg_advisory_xact_lock(hashtextextended('conversacion-dia:' || p_dia_id::text, 0));

  -- Vencida pero todavía no borrada por la limpieza: no se revive, se descarta
  -- (sus mensajes y notificaciones se van con ella) y se empieza de cero.
  delete from public.conversaciones
  where dia_id = p_dia_id and ultimo_mensaje_at <= now() - interval '15 days';

  insert into public.conversaciones (alumno_id, dia_id)
  values (v_alumno.id, p_dia_id)
  on conflict (dia_id) do nothing;
  select * into v_conversacion from public.conversaciones where dia_id = p_dia_id;

  insert into public.conversacion_mensajes (
    conversacion_id, alumno_id, dia_id, autor, autor_admin_id, texto,
    rutina_ejercicio_id, rutina_bloque_id, peso_sugerido, video_path
  )
  values (
    v_conversacion.id, v_alumno.id, p_dia_id, p_como, case when p_como = 'profe' then v_uid end, v_texto,
    p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path
  )
  returning * into v_mensaje;

  -- Renueva el plazo de toda la conversación; quien escribe queda con lo suyo leído.
  update public.conversaciones
  set ultimo_mensaje_at = v_mensaje.created_at,
      ultimo_del_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else ultimo_del_alumno_at end,
      ultimo_del_profe_at = case when p_como = 'profe' then v_mensaje.created_at else ultimo_del_profe_at end,
      leida_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else leida_alumno_at end,
      leida_profe_at = case when p_como = 'profe' then v_mensaje.created_at else leida_profe_at end
  where id = v_conversacion.id;

  -- Aviso al responsable: una sola notificación pendiente por conversación. Si
  -- ya hay una sin leer, se actualiza con el último mensaje. Las cuentas de
  -- prueba también notifican.
  if p_como = 'alumno' and v_alumno.owner_admin_id is not null then
    v_preview := regexp_replace(v_texto, '\s+', ' ', 'g');
    if v_preview = '' then
      v_preview := 'Te mandó un video.';
    end if;
    if char_length(v_preview) > 140 then
      v_preview := rtrim(left(v_preview, 139)) || '…';
    end if;
    v_titulo := coalesce(nullif(left(btrim(v_alumno.nombre), 100), ''), 'Un alumno')
      || ' te escribió sobre Semana ' || v_dia.numero_semana || ' · Día ' || v_dia.numero_dia || '.';

    update public.notificaciones
    set titulo = v_titulo, cuerpo = v_preview, created_at = now()
    where admin_id = v_alumno.owner_admin_id
      and tipo = 'mensaje_alumno'
      and leida_at is null
      and datos->>'conversacionId' = v_conversacion.id::text;
    if not found then
      insert into public.notificaciones (admin_id, alumno_id, tipo, titulo, cuerpo, datos)
      values (
        v_alumno.owner_admin_id, v_alumno.id, 'mensaje_alumno', v_titulo, v_preview,
        jsonb_build_object(
          'conversacionId', v_conversacion.id,
          'diaId', p_dia_id,
          'numeroSemana', v_dia.numero_semana,
          'numeroDia', v_dia.numero_dia,
          'nombreDia', v_dia.nombre
        )
      );
    end if;
  end if;

  return v_mensaje;
end;
$$;

revoke all on function public.enviar_mensaje_conversacion(uuid, text, text, uuid, uuid, numeric, text) from public, anon;
grant execute on function public.enviar_mensaje_conversacion(uuid, text, text, uuid, uuid, numeric, text) to authenticated;

-- Los comentarios por ejercicio o bloque que el alumno dejó al terminar la sesión
-- nacen también como mensajes anclados del hilo del día. No notifica: el aviso
-- "terminó su entrenamiento" ya lo cubre. La llama el servidor (clave de
-- servicio) con el id de la sesión que acaba de crear; nadie más.
create function public.crear_mensajes_de_sesion(p_sesion_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sesion public.sesiones;
  v_conversacion public.conversaciones;
  v_fila record;
  v_mensaje public.conversacion_mensajes;
  v_cantidad integer := 0;
begin
  select * into v_sesion from public.sesiones where id = p_sesion_id;
  if not found then
    return 0;
  end if;

  -- Solo si hay algo que contar: no se crea una conversación vacía.
  if not exists (
    select 1 from public.sesion_ejercicios where sesion_id = p_sesion_id and btrim(coalesce(comentario, '')) <> ''
  ) and not exists (
    select 1 from public.sesion_bloques where sesion_id = p_sesion_id and btrim(coalesce(comentario, '')) <> ''
  ) then
    return 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('conversacion-dia:' || v_sesion.dia_id::text, 0));

  -- Vencida y todavía no borrada: se descarta y se empieza de cero.
  delete from public.conversaciones
  where dia_id = v_sesion.dia_id and ultimo_mensaje_at <= now() - interval '15 days';

  insert into public.conversaciones (alumno_id, dia_id)
  values (v_sesion.alumno_id, v_sesion.dia_id)
  on conflict (dia_id) do nothing;
  select * into v_conversacion from public.conversaciones where dia_id = v_sesion.dia_id;

  -- Ejercicios primero, después bloques, cada uno en su orden. Solo si el ancla
  -- sigue siendo de este día (el profe pudo haber cambiado la rutina).
  for v_fila in
    select left(btrim(se.comentario), 1000) as texto, re.id as ejercicio_id, null::uuid as bloque_id
    from public.sesion_ejercicios se
    join public.rutina_ejercicios re on re.id = se.rutina_ejercicio_id
    join public.rutina_bloques rb on rb.id = re.bloque_id and rb.dia_id = v_sesion.dia_id
    where se.sesion_id = p_sesion_id and btrim(coalesce(se.comentario, '')) <> ''
    order by se.orden
  loop
    insert into public.conversacion_mensajes (
      conversacion_id, alumno_id, dia_id, autor, texto, rutina_ejercicio_id, rutina_bloque_id, created_at
    )
    values (
      v_conversacion.id, v_sesion.alumno_id, v_sesion.dia_id, 'alumno', btrim(v_fila.texto),
      v_fila.ejercicio_id, v_fila.bloque_id, clock_timestamp()
    )
    returning * into v_mensaje;
    v_cantidad := v_cantidad + 1;
  end loop;

  for v_fila in
    select left(btrim(sb.comentario), 1000) as texto, null::uuid as ejercicio_id, rb.id as bloque_id
    from public.sesion_bloques sb
    join public.rutina_bloques rb on rb.id = sb.rutina_bloque_id and rb.dia_id = v_sesion.dia_id
    where sb.sesion_id = p_sesion_id and btrim(coalesce(sb.comentario, '')) <> ''
    order by sb.orden
  loop
    insert into public.conversacion_mensajes (
      conversacion_id, alumno_id, dia_id, autor, texto, rutina_ejercicio_id, rutina_bloque_id, created_at
    )
    values (
      v_conversacion.id, v_sesion.alumno_id, v_sesion.dia_id, 'alumno', btrim(v_fila.texto),
      v_fila.ejercicio_id, v_fila.bloque_id, clock_timestamp()
    )
    returning * into v_mensaje;
    v_cantidad := v_cantidad + 1;
  end loop;

  if v_cantidad > 0 then
    update public.conversaciones
    set ultimo_mensaje_at = v_mensaje.created_at,
        ultimo_del_alumno_at = v_mensaje.created_at,
        leida_alumno_at = v_mensaje.created_at
    where id = v_conversacion.id;
  end if;

  return v_cantidad;
end;
$$;

revoke all on function public.crear_mensajes_de_sesion(uuid) from public, anon, authenticated;
grant execute on function public.crear_mensajes_de_sesion(uuid) to service_role;
