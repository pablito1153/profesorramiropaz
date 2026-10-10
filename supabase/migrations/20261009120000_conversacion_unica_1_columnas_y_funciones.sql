-- Conversación única y permanente por alumno. Spec:
-- docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md
--
-- La migración va en TRES archivos que se aplican en orden (la herramienta de
-- Supabase no acepta un pedido del tamaño del archivo entero). Cada uno es
-- atómico, se puede correr dos veces sin cambiar nada, y después de cada uno
-- el código anterior (el de producción hasta el deploy) sigue funcionando.
--
-- 1/3: columnas nuevas de conversacion_mensajes y las funciones de lectura y
-- escritura (con sus permisos en el mismo paso: Supabase les da EXECUTE a
-- todos por defecto). Aditivo: nada del código anterior las usa todavía.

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
-- Permisos de las funciones de este archivo
-- ---------------------------------------------------------------------------

revoke all on function public.conversacion_texto(public.conversacion_mensajes) from public, anon, authenticated;
revoke all on function public.conversacion_vista(uuid[]) from public, anon, authenticated;
revoke all on function public.conversacion_verificar(uuid, text) from public, anon, authenticated;

revoke all on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid) from public, anon;
revoke all on function public.conversacion_listar(uuid, text, timestamptz, uuid, integer, uuid, uuid[]) from public, anon;
revoke all on function public.conversacion_marcar_leida(uuid, text) from public, anon;
revoke all on function public.conversaciones_bandeja(integer, timestamptz, uuid) from public, anon;
grant execute on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid) to authenticated;
grant execute on function public.conversacion_listar(uuid, text, timestamptz, uuid, integer, uuid, uuid[]) to authenticated;
grant execute on function public.conversacion_marcar_leida(uuid, text) to authenticated;
grant execute on function public.conversaciones_bandeja(integer, timestamptz, uuid) to authenticated;
