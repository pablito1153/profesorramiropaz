-- Pruebas de la migración de la agenda de antropometrías (ver agenda_antropometria.mjs).
-- Corre dentro de begin … rollback.

-- Cliente sin mail.
insert into public.antropometria_clientes (id, nombre, email, telefono)
values ('00000000-0000-0000-0000-0000000000c1', 'Martín Pérez', null, '3525412345');

-- Horarios futuros.
insert into public.turnos_antropometria (id, fecha, hora, estado) values
  ('00000000-0000-0000-0000-0000000000a1', current_date + 10, '12:00', 'disponible'),
  ('00000000-0000-0000-0000-0000000000a2', current_date + 10, '12:30', 'disponible'),
  ('00000000-0000-0000-0000-0000000000a3', current_date + 11, '12:00', 'disponible'),
  ('00000000-0000-0000-0000-0000000000a4', current_date + 11, '12:30', 'disponible');

do $$
declare
  v record;
  v_ok boolean;
begin
  -- Dos turnos futuros para el mismo paciente: el trigger viejo ya no está.
  update public.turnos_antropometria
    set estado = 'reservado', cliente_id = '00000000-0000-0000-0000-0000000000c1', recordatorio_enviado_en = now()
    where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3');

  -- Cobro ligado al turno a1.
  insert into public.finanzas_ingresos_extra (admin_id, concepto, cantidad, monto, fecha, turno_id)
  values ('00000000-0000-0000-0000-0000000000ad', 'antropometria', 1, 40000, current_date + 10, '00000000-0000-0000-0000-0000000000a1');

  -- Un segundo cobro del mismo turno falla.
  begin
    insert into public.finanzas_ingresos_extra (admin_id, concepto, cantidad, monto, fecha, turno_id)
    values ('00000000-0000-0000-0000-0000000000ad', 'antropometria', 1, 40000, current_date + 10, '00000000-0000-0000-0000-0000000000a1');
    raise exception 'FALLA: se permitió cobrar dos veces el mismo turno';
  exception when unique_violation then null;
  end;

  -- Mover a1 → a4 (libre).
  v_ok := public.mover_turno_antropometria('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a4');
  if not v_ok then raise exception 'FALLA: mover a un horario libre devolvió false'; end if;

  select * into v from public.turnos_antropometria where id = '00000000-0000-0000-0000-0000000000a4';
  if v.estado <> 'reservado' or v.cliente_id <> '00000000-0000-0000-0000-0000000000c1' or v.recordatorio_enviado_en is not null then
    raise exception 'FALLA: el destino no quedó reservado para el paciente y sin recordatorio';
  end if;
  select * into v from public.turnos_antropometria where id = '00000000-0000-0000-0000-0000000000a1';
  if v.estado <> 'disponible' or v.cliente_id is not null or v.recordatorio_enviado_en is not null then
    raise exception 'FALLA: el origen no quedó libre';
  end if;
  select * into v from public.finanzas_ingresos_extra where monto = 40000;
  if v.turno_id <> '00000000-0000-0000-0000-0000000000a4' or v.fecha <> current_date + 11 then
    raise exception 'FALLA: el cobro no pasó al turno nuevo con su fecha';
  end if;

  -- Destino ocupado: false y nada cambia (a4 → a3, los dos reservados).
  v_ok := public.mover_turno_antropometria('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a3');
  if v_ok then raise exception 'FALLA: se movió a un horario ocupado'; end if;
  if (select cliente_id from public.turnos_antropometria where id = '00000000-0000-0000-0000-0000000000a4') is null then
    raise exception 'FALLA: el origen cambió al fallar el movimiento';
  end if;

  -- Origen libre: false.
  v_ok := public.mover_turno_antropometria('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
  if v_ok then raise exception 'FALLA: se movió un horario libre'; end if;

  -- Lo del flujo público ya no existe.
  if to_regclass('public.turno_accesos') is not null then raise exception 'FALLA: sigue turno_accesos'; end if;
  if exists (select 1 from pg_policies where tablename = 'turnos_antropometria') then
    raise exception 'FALLA: sigue la policy pública';
  end if;
  if has_table_privilege('anon', 'public.turnos_antropometria', 'select')
     or has_table_privilege('authenticated', 'public.antropometria_clientes', 'select') then
    raise exception 'FALLA: anon/authenticated siguen con acceso';
  end if;
  if to_regprocedure('public.reprogramar_turno(uuid,uuid,uuid)') is not null then
    raise exception 'FALLA: sigue reprogramar_turno';
  end if;
  if has_function_privilege('anon', 'public.mover_turno_antropometria(uuid,uuid)', 'execute') then
    raise exception 'FALLA: anon puede mover turnos';
  end if;

  -- La limpieza de rate_limits sigue andando.
  perform public.limpiar_seguridad_turnos();
end $$;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
