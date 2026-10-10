-- Conversación única y permanente por alumno. Spec:
-- docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md
--
-- La migración va en TRES archivos que se aplican en orden (la herramienta de
-- Supabase no acepta un pedido del tamaño del archivo entero). Cada uno es
-- atómico, se puede correr dos veces sin cambiar nada, y después de cada uno
-- el código anterior (el de producción hasta el deploy) sigue funcionando.
--
-- 3/3: los datos. Unifica las conversaciones por alumno, convierte las copias
-- de comentarios en punteros, carga los comentarios históricos, deja las
-- funciones viejas como envoltorios, cambia RLS, Realtime y cron, y verifica
-- los conteos (si algo no cierra, este archivo entero se deshace).

-- Conteo de partida para la verificación final (lo importado no cuenta: así
-- una segunda corrida compara contra lo mismo).
drop table if exists pg_temp._cu_antes;
create temp table _cu_antes as
select count(*) as mensajes from public.conversacion_mensajes where not importado;

-- ---------------------------------------------------------------------------
-- 2. Una conversación por alumno
-- ---------------------------------------------------------------------------

-- Por alumno queda la más vieja.
drop table if exists pg_temp._cu_union;
create temp table _cu_union as
select c.id, c.alumno_id,
       first_value(c.id) over (partition by c.alumno_id order by c.created_at, c.id) as queda
from public.conversaciones c;

-- Cabecera de la que queda. Lectura conservadora por lado: si en alguna había
-- algo del otro lado sin leer, la marca queda justo antes del primero de esos
-- mensajes (nada sin leer pasa a leído); si no, la lectura más reciente.
with totales as (
  select u.queda,
         count(*) as cuantas,
         max(c.ultimo_mensaje_at) as ultimo_mensaje_at,
         max(c.ultimo_del_alumno_at) as ultimo_del_alumno_at,
         max(c.ultimo_del_profe_at) as ultimo_del_profe_at,
         max(c.leida_alumno_at) as leida_alumno_at,
         max(c.leida_profe_at) as leida_profe_at
  from pg_temp._cu_union u
  join public.conversaciones c on c.id = u.id
  group by u.queda
), sin_leer as (
  select u.queda,
         min(m.created_at) filter (
           where m.autor = 'profe' and m.created_at > coalesce(c.leida_alumno_at, '-infinity')
         ) as primero_para_alumno,
         min(m.created_at) filter (
           where m.autor = 'alumno' and m.created_at > coalesce(c.leida_profe_at, '-infinity')
         ) as primero_para_profe
  from pg_temp._cu_union u
  join public.conversaciones c on c.id = u.id
  join public.conversacion_mensajes m on m.conversacion_id = c.id
  group by u.queda
)
update public.conversaciones c
set ultimo_mensaje_at = t.ultimo_mensaje_at,
    ultimo_del_alumno_at = t.ultimo_del_alumno_at,
    ultimo_del_profe_at = t.ultimo_del_profe_at,
    leida_alumno_at = coalesce(s.primero_para_alumno - interval '1 microsecond', t.leida_alumno_at),
    leida_profe_at = coalesce(s.primero_para_profe - interval '1 microsecond', t.leida_profe_at)
from totales t
left join sin_leer s on s.queda = t.queda
where c.id = t.queda and t.cuantas > 1;

update public.conversacion_mensajes m
set conversacion_id = u.queda
from pg_temp._cu_union u
where m.conversacion_id = u.id and u.id <> u.queda;

-- Las notificaciones se re-apuntan ANTES de borrar las cabeceras vacías: el
-- trigger conversaciones_limpiar_notificaciones borraría las que apuntan a ellas.
update public.notificaciones n
set datos = jsonb_set(n.datos, '{conversacionId}', to_jsonb(u.queda::text))
from pg_temp._cu_union u
where n.tipo = 'mensaje_alumno' and u.id <> u.queda and n.datos->>'conversacionId' = u.id::text;

-- Una sola pendiente por alumno y admin: queda la más reciente; las otras eran
-- el mismo aviso repetido por día.
update public.notificaciones n
set leida_at = now()
where n.tipo = 'mensaje_alumno' and n.leida_at is null
  and exists (
    select 1 from public.notificaciones n2
    where n2.tipo = 'mensaje_alumno' and n2.leida_at is null
      and n2.admin_id = n.admin_id and n2.alumno_id is not distinct from n.alumno_id
      and (n2.created_at, n2.id) > (n.created_at, n.id)
  );

-- Las cabeceras que quedaron vacías (sus mensajes ya se movieron).
delete from public.conversaciones c
using pg_temp._cu_union u
where c.id = u.id and u.id <> u.queda
  and not exists (select 1 from public.conversacion_mensajes m where m.conversacion_id = c.id);

alter table public.conversaciones alter column dia_id drop not null;
alter table public.conversaciones drop constraint if exists conversaciones_dia_id_key;
alter table public.conversaciones drop constraint if exists conversaciones_dia_id_fkey;
alter table public.conversaciones
  add constraint conversaciones_dia_id_fkey
  foreign key (dia_id) references public.entrenamiento_dias(id) on delete set null;
-- Obsoleta: solo se conserva para que un cliente viejo no falle al pedirla.
update public.conversaciones set dia_id = null where dia_id is not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'conversaciones_alumno_id_key') then
    alter table public.conversaciones add constraint conversaciones_alumno_id_key unique (alumno_id);
  end if;
end $$;
drop index if exists public.conversaciones_alumno_idx;

-- ---------------------------------------------------------------------------
-- 3. Las copias de comentarios que hizo crear_mensajes_de_sesion pasan a punteros
-- ---------------------------------------------------------------------------

-- Una copia: mensaje del alumno anclado, mismo texto que el comentario de la
-- sesión de ese día, creado a lo sumo 10 minutos después de la sesión. Toma la
-- fecha de la fila de origen (la real del comentario). No se borra nada.
with candidatas as (
  select distinct on (se.id) m.id as mensaje_id, se.id as fuente_id, se.created_at, se.ejercicio_id
  from public.conversacion_mensajes m
  join public.sesion_ejercicios se on se.rutina_ejercicio_id = m.rutina_ejercicio_id
  join public.sesiones s on s.id = se.sesion_id and s.dia_id = m.dia_id
  where m.origen = 'mensaje' and m.autor = 'alumno'
    and m.video_path is null and m.peso_sugerido is null
    and m.texto = btrim(left(btrim(se.comentario), 1000))
    and m.created_at between s.created_at and s.created_at + interval '10 minutes'
    and not exists (select 1 from public.conversacion_mensajes x where x.sesion_ejercicio_id = se.id)
  order by se.id, m.created_at
)
update public.conversacion_mensajes m
set origen = 'comentario_ejercicio', sesion_ejercicio_id = c.fuente_id, texto = null,
    created_at = c.created_at, ejercicio_id_ancla = c.ejercicio_id
from candidatas c
where m.id = c.mensaje_id;

with candidatas as (
  select distinct on (sb.id) m.id as mensaje_id, sb.id as fuente_id, sb.created_at
  from public.conversacion_mensajes m
  join public.sesion_bloques sb on sb.rutina_bloque_id = m.rutina_bloque_id
  join public.sesiones s on s.id = sb.sesion_id and s.dia_id = m.dia_id
  where m.origen = 'mensaje' and m.autor = 'alumno'
    and m.video_path is null and m.peso_sugerido is null
    and m.texto = btrim(left(btrim(sb.comentario), 1000))
    and m.created_at between s.created_at and s.created_at + interval '10 minutes'
    and not exists (select 1 from public.conversacion_mensajes x where x.sesion_bloque_id = sb.id)
  order by sb.id, m.created_at
)
update public.conversacion_mensajes m
set origen = 'comentario_bloque', sesion_bloque_id = c.fuente_id, texto = null, created_at = c.created_at
from candidatas c
where m.id = c.mensaje_id;

-- Backfill: los comentarios históricos, incluidos los de períodos archivados.
select public.conversacion_reconciliar_comentarios(true);

-- ---------------------------------------------------------------------------
-- 7. Compatibilidad con el código anterior (se borra en la migración de limpieza)
-- ---------------------------------------------------------------------------

-- Misma firma y mismo retorno que la versión de 20261007135000: un cliente
-- viejo manda al día y el mensaje cae en la conversación única.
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
  v_alumno_id uuid;
  v_id uuid := gen_random_uuid();
  v_fila public.conversacion_mensajes;
begin
  select alumno_id into v_alumno_id from public.entrenamiento_dias where id = p_dia_id;
  if v_alumno_id is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  perform public.conversacion_enviar(
    v_id, v_alumno_id, p_como, p_texto, p_dia_id,
    p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path, null
  );
  select * into v_fila from public.conversacion_mensajes where id = v_id;
  return v_fila;
end;
$$;

create or replace function public.marcar_conversacion_leida(p_dia_id uuid, p_como text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno_id uuid;
begin
  select alumno_id into v_alumno_id from public.entrenamiento_dias where id = p_dia_id;
  if v_alumno_id is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  perform public.conversacion_marcar_leida(v_alumno_id, p_como);
end;
$$;

-- Un servidor viejo (entre esta migración y el deploy) la sigue llamando al
-- guardar una sesión: los triggers ya crearon los renglones, no hay que copiar nada.
create or replace function public.crear_mensajes_de_sesion(p_sesion_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  select 0;
$$;

-- ---------------------------------------------------------------------------
-- 8. Videos: el archivo vive 15 días
-- ---------------------------------------------------------------------------

-- Sobran los archivos que ningún mensaje de los últimos 15 días referencia y
-- tienen más de 6 horas (margen para el que se subió y todavía no se mandó).
-- El mensaje queda; la interfaz muestra "Video no disponible".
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
      select 1 from public.conversacion_mensajes m
      where m.video_path = o.name and m.created_at > now() - interval '15 days'
    );
$$;

-- ---------------------------------------------------------------------------
-- 9. RLS, Realtime y limpieza programada
-- ---------------------------------------------------------------------------

-- Sin vencimiento: el alumno ve la suya y el responsable actual las de sus alumnos.
drop policy if exists "alumno ve sus conversaciones vigentes" on public.conversaciones;
drop policy if exists "responsable ve las conversaciones vigentes de sus alumnos" on public.conversaciones;
drop policy if exists "alumno ve su conversacion" on public.conversaciones;
drop policy if exists "responsable ve las conversaciones de sus alumnos" on public.conversaciones;
create policy "alumno ve su conversacion"
  on public.conversaciones for select to authenticated
  using (alumno_id = (select auth.uid()));
create policy "responsable ve las conversaciones de sus alumnos"
  on public.conversaciones for select to authenticated
  using (public.es_responsable_de(alumno_id));

-- Directo por alumno_id (más barato que pasar por la conversación, también para Realtime).
drop policy if exists "mensajes de conversaciones visibles" on public.conversacion_mensajes;
drop policy if exists "alumno y responsable ven los mensajes" on public.conversacion_mensajes;
create policy "alumno y responsable ven los mensajes"
  on public.conversacion_mensajes for select to authenticated
  using (alumno_id = (select auth.uid()) or public.es_responsable_de(alumno_id));

-- El "visto" en vivo y la bandeja escuchan los cambios de la cabecera.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversaciones'
  ) then
    alter publication supabase_realtime add table public.conversaciones;
  end if;
end $$;

-- Ya no vence nada.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'limpiar-conversaciones-vencidas') then
    perform cron.unschedule('limpiar-conversaciones-vencidas');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 10. Verificaciones: si algo no cierra, la migración entera se deshace
-- ---------------------------------------------------------------------------

do $$
declare
  v_antes bigint;
  v_despues bigint;
begin
  select mensajes into v_antes from pg_temp._cu_antes;
  select count(*) into v_despues from public.conversacion_mensajes where not importado;
  if v_despues <> v_antes then
    raise exception 'migracion: mensajes antes % y despues % (no importados)', v_antes, v_despues;
  end if;

  if exists (select 1 from public.conversaciones group by alumno_id having count(*) > 1) then
    raise exception 'migracion: hay alumnos con mas de una conversacion';
  end if;

  if exists (
    select 1 from public.conversacion_mensajes m
    join public.conversaciones c on c.id = m.conversacion_id
    where c.alumno_id <> m.alumno_id
  ) then
    raise exception 'migracion: mensajes en la conversacion de otro alumno';
  end if;

  if exists (
    select 1 from public.sesiones s
    where btrim(coalesce(s.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_id = s.id)
  ) or exists (
    select 1 from public.sesion_ejercicios se
    where btrim(coalesce(se.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_ejercicio_id = se.id)
  ) or exists (
    select 1 from public.sesion_bloques sb
    where btrim(coalesce(sb.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_bloque_id = sb.id)
  ) then
    raise exception 'migracion: hay comentarios sin su renglon en la conversacion';
  end if;
end $$;

drop table if exists pg_temp._cu_antes;
drop table if exists pg_temp._cu_union;
