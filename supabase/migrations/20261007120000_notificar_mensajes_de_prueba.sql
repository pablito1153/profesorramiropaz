-- Los mensajes de las cuentas de prueba (alumnos.es_prueba) también avisan al responsable,
-- para poder probar la conversación y la página Comentarios con esas cuentas.
create or replace function public.enviar_mensaje_conversacion(p_dia_id uuid, p_texto text, p_como text)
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
  -- prueba también notifican.
  if p_como = 'alumno' and v_alumno.owner_admin_id is not null then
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
