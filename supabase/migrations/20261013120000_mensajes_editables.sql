-- Mensajes editables, como en WhatsApp: cada lado puede corregir el texto de
-- sus propios mensajes directos durante 15 minutos. Queda la marca "editado"
-- (editado_at), sin historial de versiones. Los comentarios del entrenamiento
-- no se editan acá: su texto vive en la sesión.
--
-- Aditivo y se puede correr dos veces: el código anterior sigue funcionando
-- (no lee la columna nueva y el tipo de la vista solo suma un campo al final).

alter table public.conversacion_mensajes
  add column if not exists editado_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_attribute
    where attrelid = 'public.conversacion_mensaje_vista'::regclass
      and attname = 'editado_at' and not attisdropped
  ) then
    alter type public.conversacion_mensaje_vista add attribute editado_at timestamptz;
  end if;
end $$;

-- La misma de la conversación única, con editado_at al final.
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
    m.editado_at
  from public.conversacion_mensajes m
  left join public.entrenamiento_dias d on d.id = m.dia_id
  left join public.ejercicios e on e.id = m.ejercicio_id_ancla
  left join public.sesion_bloques sb on sb.id = m.sesion_bloque_id
  left join public.rutina_bloques rb on rb.id = m.rutina_bloque_id
  left join public.conversacion_mensajes r on r.id = m.responde_a_id
  where m.id = any(p_ids)
  order by m.created_at, m.id;
$$;

-- Corrige el texto de un mensaje propio. Mismo largo que al mandarlo; vacío
-- solo si el mensaje tiene video o peso sugerido. El mismo texto no cuenta
-- como edición. Devuelve el mensaje armado.
create or replace function public.conversacion_editar(
  p_id uuid,
  p_alumno_id uuid,
  p_como text,
  p_texto text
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
     or (char_length(v_texto) < 1 and v_mensaje.peso_sugerido is null and v_mensaje.video_path is null) then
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
        v_preview := 'Te mandó un video.';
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

revoke all on function public.conversacion_vista(uuid[]) from public, anon, authenticated;
revoke all on function public.conversacion_editar(uuid, uuid, text, text) from public, anon;
grant execute on function public.conversacion_editar(uuid, uuid, text, text) to authenticated;

-- La edición llega en vivo al otro lado: Realtime ya publica esta tabla (los
-- INSERT); el UPDATE sale por la misma publicación, con la misma RLS.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversacion_mensajes'
  ) then
    alter publication supabase_realtime add table public.conversacion_mensajes;
  end if;
end $$;
