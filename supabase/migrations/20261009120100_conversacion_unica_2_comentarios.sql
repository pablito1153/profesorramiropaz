-- Conversación única y permanente por alumno. Spec:
-- docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md
--
-- La migración va en TRES archivos que se aplican en orden (la herramienta de
-- Supabase no acepta un pedido del tamaño del archivo entero). Cada uno es
-- atómico, se puede correr dos veces sin cambiar nada, y después de cada uno
-- el código anterior (el de producción hasta el deploy) sigue funcionando.
--
-- 2/3: los comentarios de los entrenamientos (triggers, archivado y
-- reconciliación). Hasta el archivo 3 la conversación todavía no es única:
-- si un trigger corre en ese rato no puede crear su renglón (avisa
-- conversacion_sync_error y el guardado sigue), y el backfill del archivo 3
-- lo crea igual.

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

-- ---------------------------------------------------------------------------
-- Permisos de las funciones de este archivo
-- ---------------------------------------------------------------------------

revoke all on function public.conversacion_agregar_comentario(text, uuid, uuid, timestamptz, uuid, uuid, uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.conversacion_retirar_comentario(uuid, text) from public, anon, authenticated;
revoke all on function public.sesiones_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.sesion_ejercicios_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.sesion_bloques_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.conversacion_reconciliar_comentarios(boolean) from public, anon, authenticated;
grant execute on function public.conversacion_reconciliar_comentarios(boolean) to service_role;
