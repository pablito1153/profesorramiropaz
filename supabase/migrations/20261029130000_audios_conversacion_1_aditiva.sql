-- Audios en la conversación (pedido del profe, 2026-10-28): los dos lados
-- pueden grabar un audio de hasta 1 minuto, con o sin texto. Como los videos,
-- el archivo vive 15 días y después el mensaje queda con "Audio no disponible".
--
-- Aditiva para el código anterior: `conversacion_enviar` suma dos parámetros
-- con default al final (las llamadas viejas siguen resolviendo a la función
-- nueva) y el tipo de la vista solo suma campos al final.
--
-- Storage: bucket privado de 1 MB por archivo. Todos los audios van a la
-- carpeta del alumno ({alumno_id}/{uuid}.{m4a|webm|ogg}); la sube el alumno
-- (su carpeta) o su profe responsable. Igual que los videos, el borrado lo
-- hace la app con la API de Storage desde el cron diario
-- (lib/limpiar-videos-server.ts); acá queda la función que dice qué sobra.
--
-- Parte 1 de 2 (aditiva): columnas, bucket, policies, limpieza y la vista con
-- el audio. La parte 2 (20261029130100) cambia el CHECK de contenido y la
-- función de envío; hasta que corra, mandar un audio falla y reintenta.

-- 1. Columnas.
alter table public.conversacion_mensajes
  add column if not exists audio_path text,
  add column if not exists audio_segundos smallint;

alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_audio_segundos_check
  check ((audio_path is null and audio_segundos is null) or (audio_path is not null and audio_segundos between 1 and 90));

-- 2. Bucket privado, 1 MB. m4a/mp4 (iPhone y Chrome nuevo), webm y ogg (Android, Firefox).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conversacion-audios', 'conversacion-audios', false, 1048576, array['audio/mp4', 'audio/webm', 'audio/ogg'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Cuántos audios hay en la carpeta de un alumno (tope de subidas sin enviar).
create or replace function public.audios_subidos_por_alumno(p_alumno_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from storage.objects o
  where o.bucket_id = 'conversacion-audios'
    and o.name like p_alumno_id::text || '/%';
$$;
revoke all on function public.audios_subidos_por_alumno(uuid) from public, anon;
grant execute on function public.audios_subidos_por_alumno(uuid) to authenticated, service_role;

-- Sube el alumno a su carpeta, o su profe responsable a la carpeta del alumno.
-- Tope de 40 archivos por carpeta: cubre 15 días de charla y frena un abuso.
create policy "alumno y su profe suben audios de conversacion"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'conversacion-audios'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|webm|ogg)$'
    and (
      (split_part(name, '/', 1) = (select auth.uid())::text
        and exists (select 1 from public.alumnos a where a.id = (select auth.uid())))
      or public.es_responsable_de(split_part(name, '/', 1)::uuid)
    )
    and public.audios_subidos_por_alumno(split_part(name, '/', 1)::uuid) < 40
  );

-- La lectura usa la misma regla que los videos: dueño de la carpeta o su responsable.
create policy "dueno y responsable escuchan el audio de conversacion"
  on storage.objects for select to authenticated
  using (bucket_id = 'conversacion-audios' and public.puede_ver_video_conversacion(name));

-- Qué audios sobran: los que ningún mensaje referencia y tienen más de 6 horas.
create or replace function public.audios_conversacion_huerfanos()
returns table (nombre text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'conversacion-audios'
    and o.created_at < now() - interval '6 hours'
    and not exists (
      select 1 from public.conversacion_mensajes m
      where m.audio_path = o.name and m.created_at > now() - interval '15 days'
    );
$$;
revoke all on function public.audios_conversacion_huerfanos() from public, anon, authenticated;
grant execute on function public.audios_conversacion_huerfanos() to service_role;

-- 3. El tipo de la vista suma el audio al final.
do $$
begin
  if not exists (
    select 1 from pg_attribute
    where attrelid = 'public.conversacion_mensaje_vista'::regclass and attname = 'audio_path' and not attisdropped
  ) then
    alter type public.conversacion_mensaje_vista add attribute audio_path text;
  end if;
  if not exists (
    select 1 from pg_attribute
    where attrelid = 'public.conversacion_mensaje_vista'::regclass and attname = 'audio_vencido' and not attisdropped
  ) then
    alter type public.conversacion_mensaje_vista add attribute audio_vencido boolean;
  end if;
  if not exists (
    select 1 from pg_attribute
    where attrelid = 'public.conversacion_mensaje_vista'::regclass and attname = 'audio_segundos' and not attisdropped
  ) then
    alter type public.conversacion_mensaje_vista add attribute audio_segundos smallint;
  end if;
end $$;

create or replace function public.conversacion_vista(p_ids uuid[])
returns setof public.conversacion_mensaje_vista
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id, m.alumno_id, m.autor, m.autor_admin_id, m.origen,
    public.conversacion_texto(m),
    m.archivado_at is not null,
    m.importado,
    m.created_at,
    m.dia_id, d.numero_semana, d.numero_dia, d.nombre,
    m.rutina_ejercicio_id, m.rutina_bloque_id, m.ejercicio_id_ancla,
    coalesce(e.nombre, sb.nombre, rb.nombre),
    m.peso_sugerido,
    -- El archivo vive 15 días (después lo borra la limpieza diaria).
    case when m.created_at > now() - interval '15 days' then m.video_path end,
    m.video_path is not null and m.created_at <= now() - interval '15 days',
    m.responde_a_id,
    r.autor,
    left(public.conversacion_texto(r), 200),
    m.editado_at,
    case when m.created_at > now() - interval '15 days' then m.audio_path end,
    m.audio_path is not null and m.created_at <= now() - interval '15 days',
    m.audio_segundos
  from public.conversacion_mensajes m
  left join public.entrenamiento_dias d on d.id = m.dia_id
  left join public.ejercicios e on e.id = m.ejercicio_id_ancla
  left join public.sesion_bloques sb on sb.id = m.sesion_bloque_id
  left join public.rutina_bloques rb on rb.id = m.rutina_bloque_id
  left join public.conversacion_mensajes r on r.id = m.responde_a_id
  where m.id = any(p_ids)
  order by m.created_at, m.id;
$$;
revoke all on function public.conversacion_vista(uuid[]) from public, anon, authenticated;
