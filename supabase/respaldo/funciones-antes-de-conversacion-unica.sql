-- Respaldo de los objetos de producción que la migración
-- 20261009120000_conversacion_unica_por_alumno.sql reemplaza o desprograma,
-- tal como estaban el 2026-10-10 (copiados de pg_get_functiondef y cron.job).
-- El cuerpo de cada función se verificó con md5(prosrc) contra producción
-- (ver supabase/respaldo/huella-esquema.sql). Sirve para volver atrás: se
-- corre DESPUÉS de restaurar los datos de respaldos/ y de deshacer el esquema.
--
-- conversacion_verificar_acceso no la reemplaza la migración (queda sin uso
-- hasta la limpieza posterior), pero se guarda por si la limpieza la borra.

CREATE OR REPLACE FUNCTION public.conversacion_verificar_acceso(p_dia_id uuid, p_como text, p_para_escribir boolean)
 RETURNS alumnos
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_dia public.entrenamiento_dias;
  v_alumno public.alumnos;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if v_uid is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  select * into v_dia from public.entrenamiento_dias where id = p_dia_id;
  if not found then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  select * into v_alumno from public.alumnos where id = v_dia.alumno_id;

  if p_como = 'alumno' then
    if v_alumno.id <> v_uid then
      raise exception 'no_autorizado' using errcode = '42501';
    end if;
    if p_para_escribir and (
      not v_alumno.activo
      or v_dia.periodo_archivado_id is not null
      or (v_alumno.periodo_inicio is not null and v_hoy < v_alumno.periodo_inicio)
      or (v_alumno.periodo_fin is not null and v_hoy > v_alumno.periodo_fin)
    ) then
      raise exception 'fuera_de_periodo' using errcode = '42501';
    end if;
  elsif p_como = 'profe' then
    if v_alumno.owner_admin_id is null or v_alumno.owner_admin_id <> v_uid then
      raise exception 'no_es_responsable' using errcode = '42501';
    end if;
  else
    raise exception 'no_autorizado' using errcode = '42501';
  end if;

  return v_alumno;
end;
$function$;

CREATE OR REPLACE FUNCTION public.crear_mensajes_de_sesion(p_sesion_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  if not exists (
    select 1 from public.sesion_ejercicios where sesion_id = p_sesion_id and btrim(coalesce(comentario, '')) <> ''
  ) and not exists (
    select 1 from public.sesion_bloques where sesion_id = p_sesion_id and btrim(coalesce(comentario, '')) <> ''
  ) then
    return 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('conversacion-dia:' || v_sesion.dia_id::text, 0));

  delete from public.conversaciones
  where dia_id = v_sesion.dia_id and ultimo_mensaje_at <= now() - interval '15 days';

  insert into public.conversaciones (alumno_id, dia_id)
  values (v_sesion.alumno_id, v_sesion.dia_id)
  on conflict (dia_id) do nothing;
  select * into v_conversacion from public.conversaciones where dia_id = v_sesion.dia_id;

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
$function$;

CREATE OR REPLACE FUNCTION public.enviar_mensaje_conversacion(p_dia_id uuid, p_texto text, p_como text, p_rutina_ejercicio_id uuid DEFAULT NULL::uuid, p_rutina_bloque_id uuid DEFAULT NULL::uuid, p_peso_sugerido numeric DEFAULT NULL::numeric, p_video_path text DEFAULT NULL::text)
 RETURNS conversacion_mensajes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if char_length(v_texto) < 1 and p_peso_sugerido is null and p_video_path is null then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;
  if p_rutina_ejercicio_id is not null and p_rutina_bloque_id is not null then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  v_alumno := public.conversacion_verificar_acceso(p_dia_id, p_como, true);
  select * into v_dia from public.entrenamiento_dias where id = p_dia_id;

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

  if p_peso_sugerido is not null and (
    p_como <> 'profe' or p_rutina_ejercicio_id is null or p_peso_sugerido <= 0 or p_peso_sugerido >= 10000
  ) then
    raise exception 'peso_invalido' using errcode = '22023';
  end if;
  if p_video_path is not null and (
    p_como <> 'alumno'
    or p_video_path !~ ('^' || v_alumno.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$')
    or (p_rutina_ejercicio_id is null and p_rutina_bloque_id is null)
  ) then
    raise exception 'video_invalido' using errcode = '22023';
  end if;

  if p_como = 'alumno' then
    perform pg_advisory_xact_lock(hashtextextended('conversacion-alumno:' || v_uid::text, 0));
    if exists (
      select 1 from public.conversacion_mensajes
      where alumno_id = v_uid and autor = 'alumno' and created_at > now() - interval '15 seconds'
    ) then
      raise exception 'ritmo_limitado' using errcode = 'P0001';
    end if;
    if p_video_path is not null and (
      select count(*) from public.conversacion_mensajes
      where alumno_id = v_uid and video_path is not null and created_at > now() - interval '15 days'
    ) >= 3 then
      raise exception 'cuota_videos' using errcode = 'P0001';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('conversacion-dia:' || p_dia_id::text, 0));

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

  update public.conversaciones
  set ultimo_mensaje_at = v_mensaje.created_at,
      ultimo_del_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else ultimo_del_alumno_at end,
      ultimo_del_profe_at = case when p_como = 'profe' then v_mensaje.created_at else ultimo_del_profe_at end,
      leida_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else leida_alumno_at end,
      leida_profe_at = case when p_como = 'profe' then v_mensaje.created_at else leida_profe_at end
  where id = v_conversacion.id;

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
$function$;

CREATE OR REPLACE FUNCTION public.marcar_conversacion_leida(p_dia_id uuid, p_como text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_conversacion_id uuid;
begin
  perform public.conversacion_verificar_acceso(p_dia_id, p_como, false);
  select id into v_conversacion_id
  from public.conversaciones
  where dia_id = p_dia_id and ultimo_mensaje_at > now() - interval '15 days';
  if v_conversacion_id is null then
    return;
  end if;

  if p_como = 'alumno' then
    update public.conversaciones set leida_alumno_at = now() where id = v_conversacion_id;
  else
    update public.conversaciones set leida_profe_at = now() where id = v_conversacion_id;
    update public.notificaciones
    set leida_at = now()
    where admin_id = v_uid
      and tipo = 'mensaje_alumno'
      and leida_at is null
      and datos->>'conversacionId' = v_conversacion_id::text;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.videos_conversacion_huerfanos()
 RETURNS TABLE(nombre text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select o.name
  from storage.objects o
  where o.bucket_id = 'conversacion-videos'
    and o.created_at < now() - interval '6 hours'
    and not exists (
      select 1 from public.conversacion_mensajes m where m.video_path = o.name
    );
$function$;

-- Permisos que tenían (revocados para public; anon nunca).
revoke all on function public.conversacion_verificar_acceso(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.conversacion_verificar_acceso(uuid, text, boolean) to service_role;
revoke all on function public.crear_mensajes_de_sesion(uuid) from public, anon, authenticated;
grant execute on function public.crear_mensajes_de_sesion(uuid) to service_role;
revoke all on function public.enviar_mensaje_conversacion(uuid, text, text, uuid, uuid, numeric, text) from public, anon;
grant execute on function public.enviar_mensaje_conversacion(uuid, text, text, uuid, uuid, numeric, text) to authenticated, service_role;
revoke all on function public.marcar_conversacion_leida(uuid, text) from public, anon;
grant execute on function public.marcar_conversacion_leida(uuid, text) to authenticated, service_role;
revoke all on function public.videos_conversacion_huerfanos() from public, anon, authenticated;
grant execute on function public.videos_conversacion_huerfanos() to service_role;

-- La limpieza diaria que la migración desprograma (cron.job el 2026-10-10).
select cron.schedule(
  'limpiar-conversaciones-vencidas',
  '0 6 * * *',
  $$delete from public.conversaciones where ultimo_mensaje_at < now() - interval '15 days'$$
);
