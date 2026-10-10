-- Conversación única y permanente por alumno. Spec:
-- docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md
--
-- Reemplaza "una conversación por día que vence a los 15 días" por una sola
-- conversación por alumno, sin vencimiento. Los comentarios de los
-- entrenamientos entran como renglones "puntero": sin texto propio, el texto
-- sigue viviendo en sesiones / sesion_ejercicios / sesion_bloques.
--
-- Compatible con el código anterior (PWA abiertas y el servidor viejo hasta el
-- deploy): enviar_mensaje_conversacion y marcar_conversacion_leida quedan como
-- envoltorios, crear_mensajes_de_sesion no hace nada, y conversaciones.dia_id
-- sigue existiendo (en null). Una migración de limpieza posterior los borra.
--
-- Se puede correr dos veces sin cambiar nada (if not exists, on conflict,
-- bloques do). Al final verifica los conteos y aborta si algo no cierra.

-- ---------------------------------------------------------------------------
-- 1. Columnas nuevas de conversacion_mensajes
-- ---------------------------------------------------------------------------

alter table public.conversacion_mensajes
  add column if not exists origen text not null default 'mensaje',
  -- Fuente del comentario. Si la fuente se borra (reabrir/eliminar día), el
  -- trigger de borrado congela el texto acá antes (archivado_at) y la FK pasa a null.
  add column if not exists sesion_id uuid references public.sesiones(id) on delete set null,
  add column if not exists sesion_ejercicio_id uuid references public.sesion_ejercicios(id) on delete set null,
  add column if not exists sesion_bloque_id uuid references public.sesion_bloques(id) on delete set null,
  add column if not exists archivado_at timestamptz,
  -- Vino del backfill de esta migración: se muestra sin hora y nace leído.
  add column if not exists importado boolean not null default false,
  add column if not exists responde_a_id uuid references public.conversacion_mensajes(id) on delete set null;

-- Sin día: un mensaje directo no tiene. Borrar un día ya no borra la conversación.
alter table public.conversacion_mensajes alter column dia_id drop not null;
alter table public.conversacion_mensajes alter column texto drop not null;
alter table public.conversacion_mensajes drop constraint if exists conversacion_mensajes_dia_id_fkey;
alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_dia_id_fkey
  foreign key (dia_id) references public.entrenamiento_dias(id) on delete set null;

-- El CHECK del texto pasa a depender del origen.
alter table public.conversacion_mensajes drop constraint if exists conversacion_mensajes_texto_check;
alter table public.conversacion_mensajes drop constraint if exists conversacion_mensajes_origen_check;
alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_origen_check check (
    origen in ('mensaje', 'comentario_general', 'comentario_ejercicio', 'comentario_bloque')
    and case
      when origen = 'mensaje' then
        sesion_id is null and sesion_ejercicio_id is null and sesion_bloque_id is null
        and archivado_at is null
        and texto is not null and char_length(texto) <= 1000 and texto = btrim(texto)
        and (char_length(texto) >= 1 or peso_sugerido is not null or video_path is not null)
      else
        autor = 'alumno' and peso_sugerido is null and video_path is null
        and (origen = 'comentario_general' or sesion_id is null)
        and (origen = 'comentario_ejercicio' or sesion_ejercicio_id is null)
        and (origen = 'comentario_bloque' or sesion_bloque_id is null)
        -- Vigente: sin texto propio (se lee de la fuente). Archivado: texto
        -- congelado. No se exige la FK: si un archivado fallara, el `set null`
        -- no puede trabar el borrado de la sesión.
        and (
          (archivado_at is null and texto is null)
          or (archivado_at is not null and texto is not null and char_length(texto) between 1 and 2000)
        )
    end
  );

-- Un comentario, un renglón: ni la migración, ni un reintento, ni un cliente
-- viejo pueden duplicarlo.
create unique index if not exists conversacion_mensajes_sesion_uidx
  on public.conversacion_mensajes (sesion_id) where sesion_id is not null;
create unique index if not exists conversacion_mensajes_sesion_ejercicio_uidx
  on public.conversacion_mensajes (sesion_ejercicio_id) where sesion_ejercicio_id is not null;
create unique index if not exists conversacion_mensajes_sesion_bloque_uidx
  on public.conversacion_mensajes (sesion_bloque_id) where sesion_bloque_id is not null;
-- Paginación por cursor (created_at, id), de lo más nuevo a lo más viejo.
create index if not exists conversacion_mensajes_pagina_idx
  on public.conversacion_mensajes (conversacion_id, created_at desc, id desc);
drop index if exists public.conversacion_mensajes_conversacion_idx;
create index if not exists conversacion_mensajes_responde_a_idx
  on public.conversacion_mensajes (responde_a_id) where responde_a_id is not null;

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

-- ---------------------------------------------------------------------------
-- 4. Lectura: el mensaje como lo ve la interfaz
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regtype('public.conversacion_mensaje_vista') is null then
    create type public.conversacion_mensaje_vista as (
      id uuid,
      alumno_id uuid,
      autor text,
      autor_admin_id uuid,
      origen text,
      texto text,
      archivado boolean,
      importado boolean,
      created_at timestamptz,
      dia_id uuid,
      numero_semana smallint,
      numero_dia smallint,
      nombre_dia text,
      rutina_ejercicio_id uuid,
      rutina_bloque_id uuid,
      ejercicio_id_ancla uuid,
      nombre_ancla text,
      peso_sugerido numeric,
      video_path text,
      video_vencido boolean,
      responde_a_id uuid,
      responde_a_autor text,
      responde_a_texto text
    );
  end if;
end $$;

-- El texto de un renglón: el propio (mensaje o comentario archivado) o el de
-- su fuente. Interna: con un row armado a mano se podría leer cualquier comentario.
create or replace function public.conversacion_texto(m public.conversacion_mensajes)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.origen = 'mensaje' or m.archivado_at is not null then m.texto
    when m.origen = 'comentario_general' then
      (select nullif(btrim(s.comentario), '') from public.sesiones s where s.id = m.sesion_id)
    when m.origen = 'comentario_ejercicio' then
      (select nullif(btrim(se.comentario), '') from public.sesion_ejercicios se where se.id = m.sesion_ejercicio_id)
    when m.origen = 'comentario_bloque' then
      (select nullif(btrim(sb.comentario), '') from public.sesion_bloques sb where sb.id = m.sesion_bloque_id)
  end;
$$;

-- Unos mensajes ya armados, en orden cronológico. Interna: la llaman las
-- funciones públicas después de verificar quién mira.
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
    left(public.conversacion_texto(r), 200)
  from public.conversacion_mensajes m
  left join public.entrenamiento_dias d on d.id = m.dia_id
  left join public.ejercicios e on e.id = m.ejercicio_id_ancla
  left join public.sesion_bloques sb on sb.id = m.sesion_bloque_id
  left join public.rutina_bloques rb on rb.id = m.rutina_bloque_id
  left join public.conversacion_mensajes r on r.id = m.responde_a_id
  where m.id = any(p_ids)
  order by m.created_at, m.id;
$$;

-- Quién llama, como qué. `p_como` lo declara el que llama porque una misma
-- cuenta puede ser alumno y admin; acá se verifica que corresponda.
create or replace function public.conversacion_verificar(p_alumno_id uuid, p_como text)
returns public.alumnos
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_alumno public.alumnos;
begin
  if v_uid is null or p_alumno_id is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  select * into v_alumno from public.alumnos where id = p_alumno_id;
  if not found then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  if p_como = 'alumno' then
    if v_alumno.id <> v_uid then
      raise exception 'no_autorizado' using errcode = '42501';
    end if;
  elsif p_como = 'profe' then
    if v_alumno.owner_admin_id is distinct from v_uid then
      raise exception 'no_es_responsable' using errcode = '42501';
    end if;
  else
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  return v_alumno;
end;
$$;

create or replace function public.conversacion_listar(
  p_alumno_id uuid,
  p_como text,
  p_antes_at timestamptz default null,
  p_antes_id uuid default null,
  p_limite integer default 40,
  p_dia_id uuid default null,
  p_ids uuid[] default null
)
returns setof public.conversacion_mensaje_vista
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_alumno public.alumnos;
  v_conversacion uuid;
  v_limite integer := least(greatest(coalesce(p_limite, 40), 1), 100);
begin
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);
  select id into v_conversacion from public.conversaciones where alumno_id = v_alumno.id;
  if v_conversacion is null then
    return;
  end if;

  if p_ids is not null then
    -- Lo que avisó Realtime (máximo 100 por llamada).
    return query select * from public.conversacion_vista(array(
      select m.id from public.conversacion_mensajes m
      where m.conversacion_id = v_conversacion and m.id = any(p_ids[1:100])
    ));
  elsif p_dia_id is not null then
    -- Todo lo de un día, para los renglones por ejercicio (tope de seguridad).
    return query select * from public.conversacion_vista(array(
      select m.id from public.conversacion_mensajes m
      where m.conversacion_id = v_conversacion and m.dia_id = p_dia_id
      order by m.created_at desc, m.id desc
      limit 300
    ));
  else
    -- Una página: las más nuevas, o las anteriores al cursor.
    return query select * from public.conversacion_vista(array(
      select m.id from public.conversacion_mensajes m
      where m.conversacion_id = v_conversacion
        and (
          p_antes_at is null
          or (m.created_at, m.id) < (p_antes_at, coalesce(p_antes_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
        )
      order by m.created_at desc, m.id desc
      limit v_limite
    ));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Escritura
-- ---------------------------------------------------------------------------

create or replace function public.conversacion_enviar(
  p_id uuid,
  p_alumno_id uuid,
  p_como text,
  p_texto text,
  p_dia_id uuid default null,
  p_rutina_ejercicio_id uuid default null,
  p_rutina_bloque_id uuid default null,
  p_peso_sugerido numeric default null,
  p_video_path text default null,
  p_responde_a_id uuid default null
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

  -- Un envío a la vez por conversación (los dos lados). Va ANTES de buscar el
  -- id: un reintento que llega mientras el original todavía corre espera acá y
  -- después lo encuentra, en vez de chocar con el ritmo o con la clave.
  perform pg_advisory_xact_lock(hashtextextended('conversacion-alumno:' || v_alumno.id::text, 0));

  -- Reintento del mismo envío (el id lo genera el cliente): se devuelve el que ya está.
  select * into v_previo from public.conversacion_mensajes where id = p_id;
  if found then
    if v_previo.alumno_id = v_alumno.id and v_previo.autor = p_como and v_previo.origen = 'mensaje' then
      return query select * from public.conversacion_vista(array[p_id]);
      return;
    end if;
    raise exception 'id_invalido' using errcode = '22023';
  end if;

  if char_length(v_texto) > 1000
     or (char_length(v_texto) < 1 and p_peso_sugerido is null and p_video_path is null) then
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
    -- Anclar a un día exige, del lado del alumno, un día de su período vigente
    -- (misma regla que la policy "alumno lee sus propios dias").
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

  -- El peso lo sugiere solo el profe, sobre un ejercicio.
  if p_peso_sugerido is not null and (
    p_como <> 'profe' or p_rutina_ejercicio_id is null or p_peso_sugerido <= 0 or p_peso_sugerido >= 10000
  ) then
    raise exception 'peso_invalido' using errcode = '22023';
  end if;
  -- El video lo manda solo el alumno, desde su carpeta, sobre un ejercicio o bloque.
  if p_video_path is not null and (
    p_como <> 'alumno'
    or p_video_path !~ ('^' || v_alumno.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$')
    or (p_rutina_ejercicio_id is null and p_rutina_bloque_id is null)
  ) then
    raise exception 'video_invalido' using errcode = '22023';
  end if;
  if p_responde_a_id is not null and not exists (
    select 1 from public.conversacion_mensajes where id = p_responde_a_id and alumno_id = v_alumno.id
  ) then
    raise exception 'respuesta_invalida' using errcode = '22023';
  end if;

  -- Ritmo (1 cada 15 s) y cuota de videos (3 vigentes), solo del alumno y solo
  -- mensajes directos (el lock de arriba hace que dos envíos se turnen).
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
  end if;

  insert into public.conversaciones (alumno_id) values (v_alumno.id)
  on conflict (alumno_id) do nothing;
  select id into v_conversacion from public.conversaciones where alumno_id = v_alumno.id;

  begin
    insert into public.conversacion_mensajes (
      id, conversacion_id, alumno_id, dia_id, autor, autor_admin_id, origen, texto,
      rutina_ejercicio_id, rutina_bloque_id, peso_sugerido, video_path, responde_a_id
    )
    values (
      p_id, v_conversacion, v_alumno.id, p_dia_id, p_como, case when p_como = 'profe' then v_uid end, 'mensaje', v_texto,
      p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path, p_responde_a_id
    )
    returning * into v_mensaje;
  exception when unique_violation then
    -- Red de seguridad por si el id igual chocó: si es el mismo envío, se
    -- devuelve el que ya está; si es de otro, es un id inválido.
    select * into v_previo from public.conversacion_mensajes where id = p_id;
    if found and v_previo.alumno_id = v_alumno.id and v_previo.autor = p_como and v_previo.origen = 'mensaje' then
      return query select * from public.conversacion_vista(array[p_id]);
      return;
    end if;
    raise exception 'id_invalido' using errcode = '22023';
  end;

  -- Quien escribe queda con lo suyo leído.
  update public.conversaciones
  set ultimo_mensaje_at = greatest(ultimo_mensaje_at, v_mensaje.created_at),
      ultimo_del_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else ultimo_del_alumno_at end,
      ultimo_del_profe_at = case when p_como = 'profe' then v_mensaje.created_at else ultimo_del_profe_at end,
      leida_alumno_at = case when p_como = 'alumno' then greatest(leida_alumno_at, v_mensaje.created_at) else leida_alumno_at end,
      leida_profe_at = case when p_como = 'profe' then greatest(leida_profe_at, v_mensaje.created_at) else leida_profe_at end
  where id = v_conversacion;

  -- Aviso al responsable: una sola notificación pendiente por alumno, que se
  -- actualiza con el último mensaje mientras no se lea.
  if p_como = 'alumno' and v_alumno.owner_admin_id is not null then
    select coalesce(e.nombre, rb.nombre) into v_sobre
    from (select 1) x
    left join public.rutina_ejercicios re on re.id = p_rutina_ejercicio_id
    left join public.ejercicios e on e.id = re.ejercicio_id
    left join public.rutina_bloques rb on rb.id = p_rutina_bloque_id;

    v_preview := regexp_replace(v_texto, '\s+', ' ', 'g');
    if v_preview = '' then
      v_preview := 'Te mandó un video.';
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

create or replace function public.conversacion_marcar_leida(p_alumno_id uuid, p_como text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno public.alumnos;
begin
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);
  -- Solo si hay algo nuevo: así abrir la conversación no dispara eventos de más.
  if p_como = 'alumno' then
    update public.conversaciones
    set leida_alumno_at = now()
    where alumno_id = v_alumno.id
      and ultimo_del_profe_at > coalesce(leida_alumno_at, '-infinity');
  else
    update public.conversaciones
    set leida_profe_at = now()
    where alumno_id = v_alumno.id
      and ultimo_del_alumno_at > coalesce(leida_profe_at, '-infinity');
    update public.notificaciones
    set leida_at = now()
    where admin_id = (select auth.uid())
      and alumno_id = v_alumno.id
      and tipo = 'mensaje_alumno'
      and leida_at is null;
  end if;
end;
$$;

-- Bandeja del profe: sus alumnos con conversación, por actividad, con el
-- último mensaje armado y cuántos del alumno quedan sin leer (lo importado no
-- cuenta). Una sola consulta: sin N+1.
create or replace function public.conversaciones_bandeja(
  p_limite integer default 30,
  p_antes_at timestamptz default null,
  p_antes_alumno_id uuid default null
)
returns table (
  alumno_id uuid,
  nombre text,
  ultimo_mensaje_at timestamptz,
  sin_leer integer,
  leida_alumno_at timestamptz,
  ultimo public.conversacion_mensaje_vista
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.id,
    a.nombre,
    c.ultimo_mensaje_at,
    (
      select count(*)::integer from public.conversacion_mensajes m
      where m.conversacion_id = c.id and m.autor = 'alumno' and not m.importado
        and m.created_at > coalesce(c.leida_profe_at, '-infinity')
    ),
    c.leida_alumno_at,
    (
      select v from public.conversacion_vista(array(
        select m.id from public.conversacion_mensajes m
        where m.conversacion_id = c.id
        order by m.created_at desc, m.id desc
        limit 1
      )) v
    )
  from public.conversaciones c
  join public.alumnos a on a.id = c.alumno_id
  where a.owner_admin_id = (select auth.uid())
    and (p_antes_at is null or (c.ultimo_mensaje_at, c.alumno_id) < (p_antes_at, p_antes_alumno_id))
  order by c.ultimo_mensaje_at desc, c.alumno_id desc
  limit least(greatest(coalesce(p_limite, 30), 1), 100);
$$;

-- ---------------------------------------------------------------------------
-- 6. Comentarios de los entrenamientos
-- ---------------------------------------------------------------------------

-- Crea el renglón de un comentario (y la conversación si falta). Devuelve la
-- conversación si lo creó, null si ya estaba. Lo usan los triggers y la reconciliación.
create or replace function public.conversacion_agregar_comentario(
  p_origen text,
  p_alumno_id uuid,
  p_dia_id uuid,
  p_created_at timestamptz,
  p_sesion_id uuid,
  p_sesion_ejercicio_id uuid,
  p_sesion_bloque_id uuid,
  p_rutina_ejercicio_id uuid,
  p_rutina_bloque_id uuid,
  p_ejercicio_id uuid,
  p_importado boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversacion uuid;
  v_id uuid;
begin
  insert into public.conversaciones (alumno_id, ultimo_mensaje_at) values (p_alumno_id, p_created_at)
  on conflict (alumno_id) do nothing;
  select id into v_conversacion from public.conversaciones where alumno_id = p_alumno_id;

  insert into public.conversacion_mensajes (
    conversacion_id, alumno_id, dia_id, autor, origen, texto,
    sesion_id, sesion_ejercicio_id, sesion_bloque_id,
    rutina_ejercicio_id, rutina_bloque_id, ejercicio_id_ancla, created_at, importado
  )
  values (
    v_conversacion, p_alumno_id, p_dia_id, 'alumno', p_origen, null,
    p_sesion_id, p_sesion_ejercicio_id, p_sesion_bloque_id,
    p_rutina_ejercicio_id, p_rutina_bloque_id, p_ejercicio_id, p_created_at, p_importado
  )
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return null;
  end if;

  -- Sube en la bandeja. No toca la lectura del alumno: terminar un
  -- entrenamiento no es haber leído lo que escribió el profe.
  update public.conversaciones
  set ultimo_mensaje_at = greatest(ultimo_mensaje_at, p_created_at),
      ultimo_del_alumno_at = greatest(ultimo_del_alumno_at, p_created_at)
  where id = v_conversacion;
  return v_conversacion;
end;
$$;

-- La fuente de un comentario se borra o se vacía. Si lo hace el propio alumno
-- (hoy solo pasa cuando guardarSesionAction deshace un guardado a medias), el
-- comentario nunca llegó a enviarse: el renglón se borra. Si lo hace otro
-- (clave de servicio: reabrir o eliminar el día), se archiva con el texto
-- congelado, para no perder el rastro ni las respuestas que lo citan.
create or replace function public.conversacion_retirar_comentario(p_mensaje_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno_id uuid;
begin
  select alumno_id into v_alumno_id
  from public.conversacion_mensajes
  where id = p_mensaje_id and archivado_at is null;
  if v_alumno_id is null then
    return;
  end if;
  -- Borrado del alumno entero: todo se va en cascada, no hay nada que conservar.
  if not exists (select 1 from public.alumnos where id = v_alumno_id) then
    return;
  end if;
  if (select auth.uid()) = v_alumno_id then
    delete from public.conversacion_mensajes where id = p_mensaje_id;
  elsif btrim(coalesce(p_texto, '')) <> '' then
    -- Dentro de la cascada de "eliminar día" el día y la rutina ya se están
    -- borrando: se sueltan acá (después el `set null` lo haría igual), así el
    -- archivado no choca con sus claves foráneas.
    update public.conversacion_mensajes m
    set texto = left(btrim(p_texto), 2000),
        archivado_at = now(),
        dia_id = case when exists (select 1 from public.entrenamiento_dias d where d.id = m.dia_id) then m.dia_id end,
        rutina_ejercicio_id = case when exists (select 1 from public.rutina_ejercicios re where re.id = m.rutina_ejercicio_id)
                                   then m.rutina_ejercicio_id end,
        rutina_bloque_id = case when exists (select 1 from public.rutina_bloques rb where rb.id = m.rutina_bloque_id)
                                then m.rutina_bloque_id end
    where m.id = p_mensaje_id;
  end if;
end;
$$;

-- Triggers. El cuerpo va en un bloque con `exception`: si la sincronización
-- falla, el guardado del entrenamiento sigue (queda un warning en el log de
-- Postgres) y la reconciliación diaria crea lo que falte.
create or replace function public.sesiones_conversacion_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensaje uuid;
  v_fila uuid;
begin
  begin
    if tg_op = 'DELETE' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    elsif tg_op = 'INSERT' then
      if btrim(coalesce(new.comentario, '')) <> '' then
        -- now() y no new.created_at: el cliente puede mandar la fecha que quiera.
        perform public.conversacion_agregar_comentario(
          'comentario_general', new.alumno_id, new.dia_id, now(),
          new.id, null, null, null, null, null, false
        );
      end if;
    else
      if btrim(coalesce(new.comentario, '')) <> '' and btrim(coalesce(old.comentario, '')) = '' then
        perform public.conversacion_agregar_comentario(
          'comentario_general', new.alumno_id, new.dia_id, now(),
          new.id, null, null, null, null, null, false
        );
      elsif btrim(coalesce(new.comentario, '')) = '' and btrim(coalesce(old.comentario, '')) <> '' then
        select id into v_mensaje from public.conversacion_mensajes where sesion_id = old.id;
        if v_mensaje is not null then
          perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
        end if;
      end if;
    end if;
  exception when others then
    if tg_op = 'DELETE' then
      v_fila := old.id;
    else
      v_fila := new.id;
    end if;
    -- Prefijo fijo para buscarlo en los logs de Postgres; lo arregla la reconciliación diaria.
    raise warning 'conversacion_sync_error tabla=sesiones op=% id=% sqlstate=%: %',
      tg_op, v_fila, sqlstate, sqlerrm;
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return null;
end;
$$;

create or replace function public.sesion_ejercicios_conversacion_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensaje uuid;
  v_sesion public.sesiones;
  v_rutina uuid;
  v_fila uuid;
  v_agregar boolean := false;
  v_cuando timestamptz;
begin
  begin
    -- Nunca se lee OLD en un INSERT ni NEW en un DELETE (no existen).
    if tg_op = 'DELETE' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_ejercicio_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    elsif tg_op = 'INSERT' then
      v_agregar := btrim(coalesce(new.comentario, '')) <> '';
      -- La hora real del guardado, no la que pueda mandar el cliente en created_at.
      v_cuando := now();
    elsif btrim(coalesce(new.comentario, '')) <> '' then
      v_agregar := btrim(coalesce(old.comentario, '')) = '';
      v_cuando := now();
    elsif btrim(coalesce(old.comentario, '')) <> '' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_ejercicio_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    end if;
    if v_agregar then
      select * into v_sesion from public.sesiones where id = new.sesion_id;
      -- El ancla de rutina solo si el ejercicio sigue siendo de ese día.
      select re.id into v_rutina
      from public.rutina_ejercicios re
      join public.rutina_bloques rb on rb.id = re.bloque_id
      where re.id = new.rutina_ejercicio_id and rb.dia_id = v_sesion.dia_id;
      perform public.conversacion_agregar_comentario(
        'comentario_ejercicio', v_sesion.alumno_id, v_sesion.dia_id,
        v_cuando,
        null, new.id, null, v_rutina, null, new.ejercicio_id, false
      );
    end if;
  exception when others then
    if tg_op = 'DELETE' then
      v_fila := old.id;
    else
      v_fila := new.id;
    end if;
    -- Prefijo fijo para buscarlo en los logs de Postgres; lo arregla la reconciliación diaria.
    raise warning 'conversacion_sync_error tabla=sesion_ejercicios op=% id=% sqlstate=%: %',
      tg_op, v_fila, sqlstate, sqlerrm;
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return null;
end;
$$;

create or replace function public.sesion_bloques_conversacion_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensaje uuid;
  v_sesion public.sesiones;
  v_rutina uuid;
  v_fila uuid;
  v_agregar boolean := false;
  v_cuando timestamptz;
begin
  begin
    -- Nunca se lee OLD en un INSERT ni NEW en un DELETE (no existen).
    if tg_op = 'DELETE' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_bloque_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    elsif tg_op = 'INSERT' then
      v_agregar := btrim(coalesce(new.comentario, '')) <> '';
      -- La hora real del guardado, no la que pueda mandar el cliente en created_at.
      v_cuando := now();
    elsif btrim(coalesce(new.comentario, '')) <> '' then
      v_agregar := btrim(coalesce(old.comentario, '')) = '';
      v_cuando := now();
    elsif btrim(coalesce(old.comentario, '')) <> '' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_bloque_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    end if;
    if v_agregar then
      select * into v_sesion from public.sesiones where id = new.sesion_id;
      select rb.id into v_rutina
      from public.rutina_bloques rb
      where rb.id = new.rutina_bloque_id and rb.dia_id = v_sesion.dia_id;
      perform public.conversacion_agregar_comentario(
        'comentario_bloque', v_sesion.alumno_id, v_sesion.dia_id,
        v_cuando,
        null, null, new.id, null, v_rutina, null, false
      );
    end if;
  exception when others then
    if tg_op = 'DELETE' then
      v_fila := old.id;
    else
      v_fila := new.id;
    end if;
    -- Prefijo fijo para buscarlo en los logs de Postgres; lo arregla la reconciliación diaria.
    raise warning 'conversacion_sync_error tabla=sesion_bloques op=% id=% sqlstate=%: %',
      tg_op, v_fila, sqlstate, sqlerrm;
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists sesiones_conversacion_comentario_cambio on public.sesiones;
create trigger sesiones_conversacion_comentario_cambio
  after insert or update of comentario on public.sesiones
  for each row execute function public.sesiones_conversacion_comentario();
drop trigger if exists sesiones_conversacion_comentario_borrado on public.sesiones;
create trigger sesiones_conversacion_comentario_borrado
  before delete on public.sesiones
  for each row execute function public.sesiones_conversacion_comentario();

drop trigger if exists sesion_ejercicios_conversacion_comentario_cambio on public.sesion_ejercicios;
create trigger sesion_ejercicios_conversacion_comentario_cambio
  after insert or update of comentario on public.sesion_ejercicios
  for each row execute function public.sesion_ejercicios_conversacion_comentario();
drop trigger if exists sesion_ejercicios_conversacion_comentario_borrado on public.sesion_ejercicios;
create trigger sesion_ejercicios_conversacion_comentario_borrado
  before delete on public.sesion_ejercicios
  for each row execute function public.sesion_ejercicios_conversacion_comentario();

drop trigger if exists sesion_bloques_conversacion_comentario_cambio on public.sesion_bloques;
create trigger sesion_bloques_conversacion_comentario_cambio
  after insert or update of comentario on public.sesion_bloques
  for each row execute function public.sesion_bloques_conversacion_comentario();
drop trigger if exists sesion_bloques_conversacion_comentario_borrado on public.sesion_bloques;
create trigger sesion_bloques_conversacion_comentario_borrado
  before delete on public.sesion_bloques
  for each row execute function public.sesion_bloques_conversacion_comentario();

-- Pone la conversación de acuerdo con los comentarios, por si un trigger falló
-- (el guardado del entrenamiento nunca se frena por eso):
-- - crea los renglones que falten (idempotente gracias a los índices únicos);
-- - retira los renglones vigentes cuya fuente ya no tiene texto (se borró o se
--   vació y el trigger no pudo archivarla ni retirarla: no hay texto que conservar).
-- Un comentario modificado no necesita nada: su renglón lee el texto de la fuente.
-- La migración la corre con p_importado = true (backfill: nacen leídos para el
-- profe); el cron diario de la app, con false. Devuelve {creados, retirados}.
create or replace function public.conversacion_reconciliar_comentarios(p_importado boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila record;
  v_conversacion uuid;
  v_total integer := 0;
  v_retirados integer := 0;
  v_parcial integer;
  v_tocadas uuid[] := '{}';
begin
  delete from public.conversacion_mensajes m
  where m.origen = 'comentario_general' and m.archivado_at is null
    and not exists (
      select 1 from public.sesiones s where s.id = m.sesion_id and btrim(coalesce(s.comentario, '')) <> ''
    );
  get diagnostics v_parcial = row_count;
  v_retirados := v_retirados + v_parcial;
  delete from public.conversacion_mensajes m
  where m.origen = 'comentario_ejercicio' and m.archivado_at is null
    and not exists (
      select 1 from public.sesion_ejercicios se where se.id = m.sesion_ejercicio_id and btrim(coalesce(se.comentario, '')) <> ''
    );
  get diagnostics v_parcial = row_count;
  v_retirados := v_retirados + v_parcial;
  delete from public.conversacion_mensajes m
  where m.origen = 'comentario_bloque' and m.archivado_at is null
    and not exists (
      select 1 from public.sesion_bloques sb where sb.id = m.sesion_bloque_id and btrim(coalesce(sb.comentario, '')) <> ''
    );
  get diagnostics v_parcial = row_count;
  v_retirados := v_retirados + v_parcial;

  for v_fila in
    -- least(…, now()): una fecha futura mandada por el cliente no puede dejar el renglón abajo de todo.
    select 'comentario_general' as origen, s.alumno_id, s.dia_id, least(s.created_at, now()) as created_at,
           s.id as sesion_id, null::uuid as sesion_ejercicio_id, null::uuid as sesion_bloque_id,
           null::uuid as rutina_ejercicio_id, null::uuid as rutina_bloque_id, null::uuid as ejercicio_id
    from public.sesiones s
    where btrim(coalesce(s.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_id = s.id)
    union all
    select 'comentario_ejercicio', s.alumno_id, s.dia_id, least(se.created_at, now()),
           null, se.id, null,
           (select re.id from public.rutina_ejercicios re
              join public.rutina_bloques rb on rb.id = re.bloque_id
             where re.id = se.rutina_ejercicio_id and rb.dia_id = s.dia_id),
           null, se.ejercicio_id
    from public.sesion_ejercicios se
    join public.sesiones s on s.id = se.sesion_id
    where btrim(coalesce(se.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_ejercicio_id = se.id)
    union all
    select 'comentario_bloque', s.alumno_id, s.dia_id, least(sb.created_at, now()),
           null, null, sb.id,
           null,
           (select rb.id from public.rutina_bloques rb where rb.id = sb.rutina_bloque_id and rb.dia_id = s.dia_id),
           null
    from public.sesion_bloques sb
    join public.sesiones s on s.id = sb.sesion_id
    where btrim(coalesce(sb.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_bloque_id = sb.id)
    order by 4
  loop
    v_conversacion := public.conversacion_agregar_comentario(
      v_fila.origen, v_fila.alumno_id, v_fila.dia_id, v_fila.created_at,
      v_fila.sesion_id, v_fila.sesion_ejercicio_id, v_fila.sesion_bloque_id,
      v_fila.rutina_ejercicio_id, v_fila.rutina_bloque_id, v_fila.ejercicio_id, p_importado
    );
    if v_conversacion is not null then
      v_total := v_total + 1;
      v_tocadas := array_append(v_tocadas, v_conversacion);
    end if;
  end loop;

  -- Lo importado nace leído para el profe, salvo que ya hubiera algo real sin
  -- leer (en ese caso la marca no se mueve y lo real sigue sin leer).
  if p_importado and v_total > 0 then
    update public.conversaciones c
    set leida_profe_at = greatest(
      c.leida_profe_at,
      (select max(m.created_at) from public.conversacion_mensajes m
        where m.conversacion_id = c.id and m.autor = 'alumno')
    )
    where c.id = any(v_tocadas)
      and not exists (
        select 1 from public.conversacion_mensajes m
        where m.conversacion_id = c.id and m.autor = 'alumno' and not m.importado
          and m.created_at > coalesce(c.leida_profe_at, '-infinity')
      );
  end if;

  return jsonb_build_object('creados', v_total, 'retirados', v_retirados);
end;
$$;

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
-- 9. Permisos, RLS, Realtime y limpieza programada
-- ---------------------------------------------------------------------------

revoke all on function public.conversacion_texto(public.conversacion_mensajes) from public, anon, authenticated;
revoke all on function public.conversacion_vista(uuid[]) from public, anon, authenticated;
revoke all on function public.conversacion_verificar(uuid, text) from public, anon, authenticated;
revoke all on function public.conversacion_agregar_comentario(text, uuid, uuid, timestamptz, uuid, uuid, uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.conversacion_retirar_comentario(uuid, text) from public, anon, authenticated;
revoke all on function public.sesiones_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.sesion_ejercicios_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.sesion_bloques_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.conversacion_reconciliar_comentarios(boolean) from public, anon, authenticated;
grant execute on function public.conversacion_reconciliar_comentarios(boolean) to service_role;

revoke all on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid) from public, anon;
revoke all on function public.conversacion_listar(uuid, text, timestamptz, uuid, integer, uuid, uuid[]) from public, anon;
revoke all on function public.conversacion_marcar_leida(uuid, text) from public, anon;
revoke all on function public.conversaciones_bandeja(integer, timestamptz, uuid) from public, anon;
grant execute on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid) to authenticated;
grant execute on function public.conversacion_listar(uuid, text, timestamptz, uuid, integer, uuid, uuid[]) to authenticated;
grant execute on function public.conversacion_marcar_leida(uuid, text) to authenticated;
grant execute on function public.conversaciones_bandeja(integer, timestamptz, uuid) to authenticated;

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
