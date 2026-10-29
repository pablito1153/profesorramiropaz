-- Audios en la conversación, parte 2 de 2 (ver 20261029130000): un mensaje con
-- audio puede no tener texto, y `conversacion_enviar` / `conversacion_editar`
-- aceptan el audio. Reemplaza la firma de `conversacion_enviar` (drop + create
-- en la misma transacción) para que no queden dos versiones que PostgREST no
-- sepa elegir; las llamadas viejas resuelven a la nueva por los defaults.

-- Un mensaje con audio puede no tener texto; un comentario no lleva audio.
alter table public.conversacion_mensajes drop constraint conversacion_mensajes_origen_check;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_origen_check check (
  origen = any (array['mensaje', 'comentario_general', 'comentario_ejercicio', 'comentario_bloque'])
  and case
    when origen = 'mensaje' then
      sesion_id is null and sesion_ejercicio_id is null and sesion_bloque_id is null and archivado_at is null
      and texto is not null and char_length(texto) <= 1000 and texto = btrim(texto)
      and (char_length(texto) >= 1 or peso_sugerido is not null or video_path is not null or audio_path is not null)
    else
      autor = 'alumno' and peso_sugerido is null and video_path is null and audio_path is null
      and (origen = 'comentario_general' or sesion_id is null)
      and (origen = 'comentario_ejercicio' or sesion_ejercicio_id is null)
      and (origen = 'comentario_bloque' or sesion_bloque_id is null)
      and ((archivado_at is null and texto is null)
        or (archivado_at is not null and texto is not null and char_length(texto) between 1 and 2000))
  end
);

-- 4. Envío: el de la conversación única más el audio. Se reemplaza la firma
-- (drop + create en la misma transacción) para que no queden dos versiones
-- que PostgREST no sepa elegir.
drop function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid);

create function public.conversacion_enviar(
  p_id uuid,
  p_alumno_id uuid,
  p_como text,
  p_texto text,
  p_dia_id uuid default null,
  p_rutina_ejercicio_id uuid default null,
  p_rutina_bloque_id uuid default null,
  p_peso_sugerido numeric default null,
  p_video_path text default null,
  p_responde_a_id uuid default null,
  p_audio_path text default null,
  p_audio_segundos smallint default null
)
returns setof public.conversacion_mensaje_vista
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := btrim(coalesce(p_texto, ''));
  v_alumno public.alumnos;
  v_dia public.entrenamiento_dias;
  v_conversacion uuid;
  v_previo public.conversacion_mensajes;
  v_mensaje public.conversacion_mensajes;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_sobre text;
  v_preview text;
  v_titulo text;
begin
  if p_id is null then
    raise exception 'id_invalido' using errcode = '22023';
  end if;
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);
  perform pg_advisory_xact_lock(hashtextextended('conversacion-alumno:' || v_alumno.id::text, 0));
  select * into v_previo from public.conversacion_mensajes where id = p_id;
  if found then
    if v_previo.alumno_id = v_alumno.id and v_previo.autor = p_como and v_previo.origen = 'mensaje' then
      return query select * from public.conversacion_vista(array[p_id]);
      return;
    end if;
    raise exception 'id_invalido' using errcode = '22023';
  end if;
  if char_length(v_texto) > 1000
     or (char_length(v_texto) < 1 and p_peso_sugerido is null and p_video_path is null and p_audio_path is null) then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;
  if p_como = 'alumno' and not v_alumno.activo then
    raise exception 'alumno_inactivo' using errcode = '42501';
  end if;
  if p_rutina_ejercicio_id is not null and p_rutina_bloque_id is not null then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  if (p_rutina_ejercicio_id is not null or p_rutina_bloque_id is not null) and p_dia_id is null then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  if p_dia_id is not null then
    select * into v_dia from public.entrenamiento_dias where id = p_dia_id and alumno_id = v_alumno.id;
    if not found then
      raise exception 'ancla_invalida' using errcode = '22023';
    end if;
    if p_como = 'alumno' and (
      v_dia.periodo_archivado_id is not null
      or (v_alumno.periodo_inicio is not null and v_hoy < v_alumno.periodo_inicio)
      or (v_alumno.periodo_fin is not null and v_hoy > v_alumno.periodo_fin)
    ) then
      raise exception 'fuera_de_periodo' using errcode = '42501';
    end if;
  end if;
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
  -- El audio: de cualquiera de los dos lados, en la carpeta del alumno, con su duración y sin video.
  if (p_audio_path is null) <> (p_audio_segundos is null) or (p_audio_path is not null and (
    p_audio_path !~ ('^' || v_alumno.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|webm|ogg)$')
    or p_audio_segundos not between 1 and 90
    or p_video_path is not null
  )) then
    raise exception 'audio_invalido' using errcode = '22023';
  end if;
  if p_responde_a_id is not null and not exists (
    select 1 from public.conversacion_mensajes where id = p_responde_a_id and alumno_id = v_alumno.id
  ) then
    raise exception 'respuesta_invalida' using errcode = '22023';
  end if;
  if p_como = 'alumno' then
    if exists (
      select 1 from public.conversacion_mensajes
      where alumno_id = v_alumno.id and autor = 'alumno' and origen = 'mensaje'
        and created_at > now() - interval '15 seconds'
    ) then
      raise exception 'ritmo_limitado' using errcode = 'P0001';
    end if;
    if p_video_path is not null and (
      select count(*) from public.conversacion_mensajes
      where alumno_id = v_alumno.id and video_path is not null and created_at > now() - interval '15 days'
    ) >= 3 then
      raise exception 'cuota_videos' using errcode = 'P0001';
    end if;
    -- Máximo 20 audios vigentes del alumno (lo vencido aún sin limpiar no cuenta).
    if p_audio_path is not null and (
      select count(*) from public.conversacion_mensajes
      where alumno_id = v_alumno.id and autor = 'alumno' and audio_path is not null
        and created_at > now() - interval '15 days'
    ) >= 20 then
      raise exception 'cuota_audios' using errcode = 'P0001';
    end if;
  end if;
  insert into public.conversaciones (alumno_id) values (v_alumno.id)
  on conflict (alumno_id) do nothing;
  select id into v_conversacion from public.conversaciones where alumno_id = v_alumno.id;
  begin
    insert into public.conversacion_mensajes (
      id, conversacion_id, alumno_id, dia_id, autor, autor_admin_id, origen, texto,
      rutina_ejercicio_id, rutina_bloque_id, peso_sugerido, video_path, responde_a_id,
      audio_path, audio_segundos
    )
    values (
      p_id, v_conversacion, v_alumno.id, p_dia_id, p_como, case when p_como = 'profe' then v_uid end, 'mensaje', v_texto,
      p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path, p_responde_a_id,
      p_audio_path, p_audio_segundos
    )
    returning * into v_mensaje;
  exception when unique_violation then
    select * into v_previo from public.conversacion_mensajes where id = p_id;
    if found and v_previo.alumno_id = v_alumno.id and v_previo.autor = p_como and v_previo.origen = 'mensaje' then
      return query select * from public.conversacion_vista(array[p_id]);
      return;
    end if;
    raise exception 'id_invalido' using errcode = '22023';
  end;
  update public.conversaciones
  set ultimo_mensaje_at = greatest(ultimo_mensaje_at, v_mensaje.created_at),
      ultimo_del_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else ultimo_del_alumno_at end,
      ultimo_del_profe_at = case when p_como = 'profe' then v_mensaje.created_at else ultimo_del_profe_at end,
      leida_alumno_at = case when p_como = 'alumno' then greatest(leida_alumno_at, v_mensaje.created_at) else leida_alumno_at end,
      leida_profe_at = case when p_como = 'profe' then greatest(leida_profe_at, v_mensaje.created_at) else leida_profe_at end
  where id = v_conversacion;
  if p_como = 'alumno' and v_alumno.owner_admin_id is not null then
    select coalesce(e.nombre, rb.nombre) into v_sobre
    from (select 1) x
    left join public.rutina_ejercicios re on re.id = p_rutina_ejercicio_id
    left join public.ejercicios e on e.id = re.ejercicio_id
    left join public.rutina_bloques rb on rb.id = p_rutina_bloque_id;
    v_preview := regexp_replace(v_texto, '\s+', ' ', 'g');
    if v_preview = '' then
      v_preview := case when p_audio_path is not null then 'Te mandó un audio.' else 'Te mandó un video.' end;
    end if;
    if char_length(v_preview) > 140 then
      v_preview := rtrim(left(v_preview, 139)) || '…';
    end if;
    v_titulo := coalesce(nullif(left(btrim(v_alumno.nombre), 100), ''), 'Un alumno') || ' te escribió'
      || case when v_sobre is not null then ' sobre ' || left(v_sobre, 80) else '' end || '.';
    update public.notificaciones
    set titulo = v_titulo,
        cuerpo = v_preview,
        created_at = now(),
        datos = jsonb_build_object(
          'conversacionId', v_conversacion,
          'diaId', p_dia_id,
          'numeroSemana', v_dia.numero_semana,
          'numeroDia', v_dia.numero_dia,
          'nombreDia', v_dia.nombre
        )
    where admin_id = v_alumno.owner_admin_id
      and alumno_id = v_alumno.id
      and tipo = 'mensaje_alumno'
      and leida_at is null;
    if not found then
      insert into public.notificaciones (admin_id, alumno_id, tipo, titulo, cuerpo, datos)
      values (
        v_alumno.owner_admin_id, v_alumno.id, 'mensaje_alumno', v_titulo, v_preview,
        jsonb_build_object(
          'conversacionId', v_conversacion,
          'diaId', p_dia_id,
          'numeroSemana', v_dia.numero_semana,
          'numeroDia', v_dia.numero_dia,
          'nombreDia', v_dia.nombre
        )
      );
    end if;
  end if;
  return query select * from public.conversacion_vista(array[v_mensaje.id]);
end;
$$;
revoke all on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid, text, smallint) from public, anon;
grant execute on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid, text, smallint) to authenticated, service_role;

-- 5. Editar: un mensaje con audio puede quedar sin texto, como uno con video.
create or replace function public.conversacion_editar(p_id uuid, p_alumno_id uuid, p_como text, p_texto text)
returns setof public.conversacion_mensaje_vista
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := btrim(coalesce(p_texto, ''));
  v_alumno public.alumnos;
  v_mensaje public.conversacion_mensajes;
  v_preview text;
begin
  if p_id is null then
    raise exception 'id_invalido' using errcode = '22023';
  end if;
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);

  -- El mismo turno que los envíos de esta conversación.
  perform pg_advisory_xact_lock(hashtextextended('conversacion-alumno:' || v_alumno.id::text, 0));

  select * into v_mensaje from public.conversacion_mensajes
  where id = p_id and alumno_id = v_alumno.id
  for update;
  -- Solo lo propio: el alumno sus mensajes; el profe los que escribió él
  -- (si reasignaron al alumno, el profe nuevo no edita los del anterior).
  if not found
     or v_mensaje.origen <> 'mensaje'
     or v_mensaje.autor <> p_como
     or (p_como = 'profe' and v_mensaje.autor_admin_id is distinct from v_uid) then
    raise exception 'no_editable' using errcode = '42501';
  end if;
  if v_mensaje.created_at <= now() - interval '15 minutes' then
    raise exception 'edicion_vencida' using errcode = 'P0001';
  end if;
  if p_como = 'alumno' and not v_alumno.activo then
    raise exception 'alumno_inactivo' using errcode = '42501';
  end if;
  if char_length(v_texto) > 1000
     or (char_length(v_texto) < 1 and v_mensaje.peso_sugerido is null and v_mensaje.video_path is null
         and v_mensaje.audio_path is null) then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;

  if v_texto is distinct from v_mensaje.texto then
    update public.conversacion_mensajes
    set texto = v_texto, editado_at = now()
    where id = p_id;

    -- Si es el último mensaje del alumno y el aviso al profe sigue sin leer,
    -- el aviso muestra el texto corregido.
    if p_como = 'alumno' and v_alumno.owner_admin_id is not null and not exists (
      select 1 from public.conversacion_mensajes
      where alumno_id = v_alumno.id and autor = 'alumno' and origen = 'mensaje'
        and (created_at, id) > (v_mensaje.created_at, v_mensaje.id)
    ) then
      v_preview := regexp_replace(v_texto, '\s+', ' ', 'g');
      if v_preview = '' then
        v_preview := case when v_mensaje.audio_path is not null then 'Te mandó un audio.' else 'Te mandó un video.' end;
      end if;
      if char_length(v_preview) > 140 then
        v_preview := rtrim(left(v_preview, 139)) || '…';
      end if;
      update public.notificaciones
      set cuerpo = v_preview
      where admin_id = v_alumno.owner_admin_id
        and alumno_id = v_alumno.id
        and tipo = 'mensaje_alumno'
        and leida_at is null;
    end if;
  end if;

  return query select * from public.conversacion_vista(array[p_id]);
end;
$$;
revoke all on function public.conversacion_editar(uuid, uuid, text, text) from public, anon;
grant execute on function public.conversacion_editar(uuid, uuid, text, text) to authenticated;
