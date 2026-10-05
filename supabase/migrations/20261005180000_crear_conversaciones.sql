-- Conversación con el profe: una conversación por día de entrenamiento entre el
-- alumno y su profesor responsable (`alumnos.owner_admin_id` actual). Temporal:
-- desaparece 15 días después del último mensaje. Ver
-- docs/superpowers/specs/2026-10-05-conversacion-con-el-profe-design.md.
--
-- Nadie escribe directo en estas tablas: todo pasa por
-- `enviar_mensaje_conversacion` y `marcar_conversacion_leida`, que deciden
-- quién es quién con auth.uid(). Lectura por RLS: el alumno las suyas, el
-- responsable actual las de sus alumnos, y solo las vigentes.

create extension if not exists pg_cron with schema pg_catalog;

create table public.conversaciones (
  id                   uuid primary key default gen_random_uuid(),
  alumno_id            uuid not null references public.alumnos(id) on delete cascade,
  -- Una conversación por día. Una vencida que la limpieza todavía no borró la
  -- descarta `enviar_mensaje_conversacion` antes de crear la nueva.
  dia_id               uuid not null unique references public.entrenamiento_dias(id) on delete cascade,
  -- Lo renueva cada mensaje; la conversación vence 15 días después.
  ultimo_mensaje_at    timestamptz not null default now(),
  ultimo_del_alumno_at timestamptz,
  ultimo_del_profe_at  timestamptz,
  -- Hasta cuándo leyó cada lado. La del profe es de la conversación y no de un
  -- admin: si cambia el responsable, el nuevo la hereda.
  leida_alumno_at      timestamptz,
  leida_profe_at       timestamptz,
  created_at           timestamptz not null default now()
);

create index conversaciones_alumno_idx on public.conversaciones (alumno_id);
create index conversaciones_ultimo_mensaje_idx on public.conversaciones (ultimo_mensaje_at);

create table public.conversacion_mensajes (
  id              uuid primary key default gen_random_uuid(),
  conversacion_id uuid not null references public.conversaciones(id) on delete cascade,
  -- Copias de la conversación: Realtime filtra por una sola columna
  -- (`alumno_id=eq.X`) y la vista necesita saber de qué día es cada mensaje.
  alumno_id       uuid not null references public.alumnos(id) on delete cascade,
  dia_id          uuid not null references public.entrenamiento_dias(id) on delete cascade,
  autor           text not null check (autor in ('alumno', 'profe')),
  -- Qué profe lo escribió (null si fue el alumno, o si después se borró ese admin).
  autor_admin_id  uuid references public.admins(id) on delete set null,
  -- Mismo tope que LARGO_MAXIMO_MENSAJE en lib/conversaciones.ts.
  texto           text not null check (char_length(texto) between 1 and 1000 and texto = btrim(texto)),
  created_at      timestamptz not null default now()
);

create index conversacion_mensajes_conversacion_idx on public.conversacion_mensajes (conversacion_id, created_at);
create index conversacion_mensajes_alumno_idx on public.conversacion_mensajes (alumno_id, created_at);
create index conversacion_mensajes_dia_idx on public.conversacion_mensajes (dia_id);
create index conversacion_mensajes_autor_admin_idx on public.conversacion_mensajes (autor_admin_id);

alter table public.conversaciones enable row level security;
alter table public.conversacion_mensajes enable row level security;

-- Solo las vigentes: lo vencido no se ve aunque la limpieza todavía no haya corrido.
create policy "alumno ve sus conversaciones vigentes"
  on public.conversaciones for select to authenticated
  using (
    alumno_id = (select auth.uid())
    and ultimo_mensaje_at > now() - interval '15 days'
  );

-- Si quien consulta es el responsable ACTUAL del alumno. Es `security definer`
-- porque el admin no puede leer `alumnos` con su sesión (la RLS de esa tabla
-- solo deja al alumno leer su fila), y desde la policy el `exists` daría
-- siempre falso.
create function public.es_responsable_de(p_alumno_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.alumnos a
    where a.id = p_alumno_id and a.owner_admin_id = (select auth.uid())
  );
$$;

revoke all on function public.es_responsable_de(uuid) from public, anon;
grant execute on function public.es_responsable_de(uuid) to authenticated;

-- El responsable ACTUAL: si cambia owner_admin_id, el acceso cambia en el acto.
create policy "responsable ve las conversaciones vigentes de sus alumnos"
  on public.conversaciones for select to authenticated
  using (
    ultimo_mensaje_at > now() - interval '15 days'
    and public.es_responsable_de(alumno_id)
  );

-- Un mensaje se ve si se ve su conversación (la subconsulta ya pasa por la RLS de arriba).
create policy "mensajes de conversaciones visibles"
  on public.conversacion_mensajes for select to authenticated
  using (exists (select 1 from public.conversaciones c where c.id = conversacion_mensajes.conversacion_id));

revoke all on table public.conversaciones from anon, authenticated;
revoke all on table public.conversacion_mensajes from anon, authenticated;
grant select on table public.conversaciones to authenticated;
grant select on table public.conversacion_mensajes to authenticated;

-- Notificaciones: tipo nuevo para los mensajes del alumno, una pendiente por conversación.
alter table public.notificaciones drop constraint notificaciones_tipo_check;
alter table public.notificaciones
  add constraint notificaciones_tipo_check check (tipo in ('entrenamiento_completado', 'mensaje_alumno'));
create index notificaciones_conversacion_idx on public.notificaciones ((datos->>'conversacionId'))
  where tipo = 'mensaje_alumno';

-- Quién llama, como qué. `p_como` lo declara el que llama ('alumno' o 'profe')
-- porque una misma cuenta puede ser alumno y admin a la vez; acá se verifica
-- que de verdad pueda actuar así. Devuelve el alumno del día o corta con error.
create function public.conversacion_verificar_acceso(p_dia_id uuid, p_como text, p_para_escribir boolean)
returns public.alumnos
language plpgsql
stable
security definer
set search_path = ''
as $$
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
    -- Para escribir: activo y en un día de su período vigente (misma regla que
    -- la policy "alumno lee sus propios dias"), terminado o no.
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
$$;

revoke all on function public.conversacion_verificar_acceso(uuid, text, boolean) from public, anon, authenticated;

create function public.enviar_mensaje_conversacion(p_dia_id uuid, p_texto text, p_como text)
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
  if char_length(v_texto) < 1 or char_length(v_texto) > 1000 then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;
  v_alumno := public.conversacion_verificar_acceso(p_dia_id, p_como, true);
  select * into v_dia from public.entrenamiento_dias where id = p_dia_id;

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

  insert into public.conversacion_mensajes (conversacion_id, alumno_id, dia_id, autor, autor_admin_id, texto)
  values (v_conversacion.id, v_alumno.id, p_dia_id, p_como, case when p_como = 'profe' then v_uid end, v_texto)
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
  -- prueba no notifican (misma regla que "terminó su entrenamiento").
  if p_como = 'alumno' and v_alumno.owner_admin_id is not null and not v_alumno.es_prueba then
    v_preview := regexp_replace(v_texto, '\s+', ' ', 'g');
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

create function public.marcar_conversacion_leida(p_dia_id uuid, p_como text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.enviar_mensaje_conversacion(uuid, text, text) from public, anon;
revoke all on function public.marcar_conversacion_leida(uuid, text) from public, anon;
grant execute on function public.enviar_mensaje_conversacion(uuid, text, text) to authenticated;
grant execute on function public.marcar_conversacion_leida(uuid, text) to authenticated;

-- Si se borra una conversación (vencida, o porque se borró el día o el
-- alumno), sus notificaciones dejan de tener sentido.
create function public.conversaciones_limpiar_notificaciones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notificaciones
  where tipo = 'mensaje_alumno' and datos->>'conversacionId' = old.id::text;
  return old;
end;
$$;

revoke all on function public.conversaciones_limpiar_notificaciones() from public, anon, authenticated;

create trigger conversaciones_limpiar_notificaciones
  after delete on public.conversaciones
  for each row execute function public.conversaciones_limpiar_notificaciones();

-- Cambio de responsable: las notificaciones de mensajes pendientes del anterior
-- se borran (llevan el texto del alumno y la conversación ya no es con él). Las
-- de "terminó su entrenamiento" quedan con quien las recibió.
create function public.alumnos_limpiar_avisos_del_responsable_anterior()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.owner_admin_id is not null and old.owner_admin_id is distinct from new.owner_admin_id then
    delete from public.notificaciones
    where admin_id = old.owner_admin_id
      and alumno_id = new.id
      and tipo = 'mensaje_alumno'
      and leida_at is null;
  end if;
  return new;
end;
$$;

revoke all on function public.alumnos_limpiar_avisos_del_responsable_anterior() from public, anon, authenticated;

create trigger alumnos_limpiar_avisos_del_responsable_anterior
  after update of owner_admin_id on public.alumnos
  for each row execute function public.alumnos_limpiar_avisos_del_responsable_anterior();

-- En vivo: el alumno y el profe ven los mensajes nuevos sin recargar.
alter publication supabase_realtime add table public.conversacion_mensajes;

-- Limpieza diaria, 03:00 en Argentina. La RLS ya esconde lo vencido y el envío
-- no lo revive: esto solo libera espacio.
select cron.schedule(
  'limpiar-conversaciones-vencidas',
  '0 6 * * *',
  $$delete from public.conversaciones where ultimo_mensaje_at < now() - interval '15 days'$$
);
