-- Parte E (spec 2026-10-07): videos de técnica del alumno en la conversación.
-- Aditiva. Prioridad: no gastar storage (bucket de 6 MB, solo mp4, 3 videos
-- vigentes por alumno y limpieza de huérfanos).
--
-- Sobre el borrado de archivos: en este proyecto `storage.objects` tiene el
-- trigger `storage.protect_delete`, que rechaza el DELETE por SQL ("Use the
-- Storage API instead"), y aun si se lo saltara solo se borraría la fila, no el
-- archivo físico. Por eso NO se limpia desde pg_cron ni con un trigger: la
-- limpieza la hace la app con la API de Storage (clave de servicio) desde el
-- cron diario de Vercel (lib/limpiar-videos-server.ts). Esta migración deja la
-- función que dice qué archivos sobran.

-- Bucket privado, 6 MB, solo mp4.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conversacion-videos', 'conversacion-videos', false, 6291456, array['video/mp4'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Cuántos archivos tiene un alumno en su carpeta (tope de subidas sin enviar).
create or replace function public.videos_subidos_por_alumno(p_alumno_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from storage.objects o
  where o.bucket_id = 'conversacion-videos'
    and o.name like p_alumno_id::text || '/%';
$$;
revoke all on function public.videos_subidos_por_alumno(uuid) from public, anon;
grant execute on function public.videos_subidos_por_alumno(uuid) to authenticated, service_role;

-- ¿Puede quien llama leer este objeto? El alumno dueño de la carpeta o su
-- responsable actual. El nombre se valida con regex antes de castear a uuid.
create or replace function public.puede_ver_video_conversacion(p_nombre text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_nombre ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then
      split_part(p_nombre, '/', 1)::uuid = (select auth.uid())
      or public.es_responsable_de(split_part(p_nombre, '/', 1)::uuid)
    else false
  end;
$$;
revoke all on function public.puede_ver_video_conversacion(text) from public, anon;
grant execute on function public.puede_ver_video_conversacion(text) to authenticated, service_role;

-- Políticas: insert solo en la carpeta propia (y solo si es alumno, con tope de
-- 5 archivos en la carpeta); lectura del dueño y su responsable; sin update ni
-- delete para nadie con sesión (el borrado lo hace la app con la clave de servicio).
create policy "alumno sube su video de conversacion"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'conversacion-videos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$'
    and split_part(name, '/', 1) = (select auth.uid())::text
    and exists (select 1 from public.alumnos a where a.id = (select auth.uid()))
    and public.videos_subidos_por_alumno((select auth.uid())) < 5
  );

create policy "dueno y responsable leen el video de conversacion"
  on storage.objects for select to authenticated
  using (bucket_id = 'conversacion-videos' and public.puede_ver_video_conversacion(name));

-- Qué archivos del bucket sobran: los que ningún mensaje vigente referencia y
-- tienen más de 6 horas (margen para el que se subió y todavía no se mandó).
-- Cubre vencimiento a los 15 días, borrado del día/alumno y subidas abandonadas.
create or replace function public.videos_conversacion_huerfanos()
returns table (nombre text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'conversacion-videos'
    and o.created_at < now() - interval '6 hours'
    and not exists (
      select 1 from public.conversacion_mensajes m where m.video_path = o.name
    );
$$;
revoke all on function public.videos_conversacion_huerfanos() from public, anon, authenticated;
grant execute on function public.videos_conversacion_huerfanos() to service_role;

-- Envío: igual que la versión vigente (hilos por ejercicio + peso sugerido), más
-- dos reglas del video: va anclado a un ejercicio o bloque, y el alumno puede
-- tener 3 videos vigentes (15 días) como máximo -> 'cuota_videos'.
create or replace function public.enviar_mensaje_conversacion(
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
  -- El video lo manda solo el alumno, desde su carpeta del bucket, sobre un ejercicio o bloque.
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
    -- Máximo 3 videos vigentes por alumno (lo vencido aún sin limpiar no cuenta).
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
$$;
