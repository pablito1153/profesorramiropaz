-- Pruebas de la conversación única por alumno. Se corren DESPUÉS de la
-- migración, en la misma transacción, y siempre terminan en rollback:
--   begin; <migración>; <este archivo>; rollback;
-- Cada bloque `do` levanta 'FALLO …' si algo no da lo esperado.
--
-- A  profe responsable de X, Y, W (y de sí mismo como alumno: cuenta doble)
-- B  otro profe, responsable de Z
-- X  alumno con período vigente   Y  alumno con período vencido
-- Z  alumno de B                  W  alumno inactivo

create or replace function pg_temp.ser(p_uid uuid) returns void language plpgsql as $$
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '', true);
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- Corre el reloj de los mensajes directos del alumno para no chocar con el ritmo de 15 s.
create or replace function pg_temp.correr_reloj(p_alumno uuid) returns void language sql as $$
  update public.conversacion_mensajes set created_at = created_at - interval '1 minute'
  where alumno_id = p_alumno and origen = 'mensaje' and autor = 'alumno';
$$;

-- Fallas forzadas: con `set_config('zz.falla', 'on', true)` falla cualquier
-- alta, baja o archivado en conversacion_mensajes, pero NO el `set null` de las
-- FKs (con un CHECK false también fallaría ese y no se podría probar el borrado).
create function public.zz_prueba_falla() returns trigger language plpgsql as $$
begin
  raise exception 'falla forzada de prueba';
end $$;
create trigger zz_prueba_falla_alta_baja before insert or delete on public.conversacion_mensajes
  for each row when (current_setting('zz.falla', true) = 'on')
  execute function public.zz_prueba_falla();
create trigger zz_prueba_falla_archivado before update on public.conversacion_mensajes
  for each row when (current_setting('zz.falla', true) = 'on' and new.archivado_at is distinct from old.archivado_at)
  execute function public.zz_prueba_falla();

insert into auth.users (id, email) values
  ('0a000000-0000-4000-8000-00000000000a', 'test-profe-a@ejemplo.local'),
  ('0b000000-0000-4000-8000-00000000000b', 'test-profe-b@ejemplo.local'),
  ('0c000000-0000-4000-8000-00000000000c', 'test-alumno-x@ejemplo.local'),
  ('0d000000-0000-4000-8000-00000000000d', 'test-alumno-y@ejemplo.local'),
  ('0e000000-0000-4000-8000-00000000000e', 'test-alumno-z@ejemplo.local'),
  ('0f000000-0000-4000-8000-00000000000f', 'test-alumno-w@ejemplo.local');

insert into public.admins (id, nombre, email) values
  ('0a000000-0000-4000-8000-00000000000a', 'Profe A', 'test-profe-a@ejemplo.local'),
  ('0b000000-0000-4000-8000-00000000000b', 'Profe B', 'test-profe-b@ejemplo.local');

insert into public.alumnos (id, nombre, email, activo, owner_admin_id, periodo_inicio, periodo_fin) values
  ('0a000000-0000-4000-8000-00000000000a', 'Profe A como alumno', 'test-profe-a@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a', null, null),
  ('0c000000-0000-4000-8000-00000000000c', 'Alumno X', 'test-alumno-x@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a', current_date - 30, current_date + 30),
  ('0d000000-0000-4000-8000-00000000000d', 'Alumno Y', 'test-alumno-y@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a', current_date - 60, current_date - 10),
  ('0e000000-0000-4000-8000-00000000000e', 'Alumno Z', 'test-alumno-z@ejemplo.local', true,
     '0b000000-0000-4000-8000-00000000000b', null, null),
  ('0f000000-0000-4000-8000-00000000000f', 'Alumno W', 'test-alumno-w@ejemplo.local', false,
     '0a000000-0000-4000-8000-00000000000a', null, null);

insert into public.ejercicios (id, nombre) values ('1a000000-0000-4000-8000-000000000001', 'Press de banca (test)');
insert into public.periodos_archivados (id, alumno_id, numero)
  values ('1b000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 1);

insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia, periodo_archivado_id) values
  ('2a000000-0000-4000-8000-000000000000', '0c000000-0000-4000-8000-00000000000c', 1, 1, '1b000000-0000-4000-8000-000000000001'),
  ('2a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 1, 1, null),
  ('2a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 1, 2, null),
  ('2a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c', 1, 3, null),
  ('2b000000-0000-4000-8000-000000000001', '0d000000-0000-4000-8000-00000000000d', 1, 1, null);

insert into public.rutina_bloques (id, alumno_id, nombre, orden, dia_id, modalidad) values
  ('3a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 'Bloque A', 1,
     '2a000000-0000-4000-8000-000000000001', 'normal'),
  ('3a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 'AMRAP final', 2,
     '2a000000-0000-4000-8000-000000000001', 'amrap');
insert into public.rutina_ejercicios (id, alumno_id, ejercicio_id, series, repeticiones, orden, bloque_id) values
  ('4a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c',
     '1a000000-0000-4000-8000-000000000001', 3, '10', 1, '3a000000-0000-4000-8000-000000000001');

-- 1. Una conversación por alumno -------------------------------------------
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Profe, ¿podemos cambiar el entrenamiento del viernes?');
  if v.id is null or v.origen <> 'mensaje' or v.autor <> 'alumno' or v.dia_id is not null then
    raise exception 'FALLO 1a: mensaje directo mal armado %', v;
  end if;
end $$;
reset role;
do $$
begin
  begin
    insert into public.conversaciones (alumno_id) values ('0c000000-0000-4000-8000-00000000000c');
    raise exception 'FALLO 1b: se pudo crear una segunda conversacion';
  exception when unique_violation then null;
  end;
end $$;

-- 2. Reintento con el mismo id: no duplica (aunque esté dentro de los 15 s) --
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record; n integer;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Profe, ¿podemos cambiar el entrenamiento del viernes?');
  select count(*) into n from public.conversacion_mensajes where id = '8a000000-0000-4000-8000-000000000001';
  if v.id <> '8a000000-0000-4000-8000-000000000001' or n <> 1 then
    raise exception 'FALLO 2a: el reintento no fue idempotente';
  end if;
  begin
    perform public.conversacion_enviar(
      '8a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 'alumno', 'otro');
    raise exception 'FALLO 2b: no aplico el ritmo';
  exception when others then
    if sqlerrm <> 'ritmo_limitado' then raise; end if;
  end;
end $$;

-- 3. Respuesta del profe citando, y una sola notificación por alumno ---------
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record; n integer;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c', 'profe',
    'Sí, lo pasamos al sábado', p_responde_a_id => '8a000000-0000-4000-8000-000000000001');
  if v.autor <> 'profe' or v.autor_admin_id <> '0a000000-0000-4000-8000-00000000000a'
     or v.responde_a_id <> '8a000000-0000-4000-8000-000000000001' or v.responde_a_autor <> 'alumno'
     or v.responde_a_texto not like 'Profe, ¿podemos%' then
    raise exception 'FALLO 3a: respuesta mal armada %', v;
  end if;
  select count(*) into n from public.notificaciones
  where admin_id = '0a000000-0000-4000-8000-00000000000a' and alumno_id = '0c000000-0000-4000-8000-00000000000c'
    and tipo = 'mensaje_alumno' and leida_at is null;
  if n <> 1 then raise exception 'FALLO 3b: notificaciones pendientes %', n; end if;
  -- El reintento del profe con el mismo id tampoco duplica ni falla.
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c', 'profe',
    'Sí, lo pasamos al sábado', p_responde_a_id => '8a000000-0000-4000-8000-000000000001');
  select count(*) into n from public.conversacion_mensajes where id = '8a000000-0000-4000-8000-000000000003';
  if n <> 1 or v.id <> '8a000000-0000-4000-8000-000000000003' then raise exception 'FALLO 3c: reintento del profe'; end if;
end $$;

-- 4. Permisos de escritura ---------------------------------------------------
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'me hago el profe');
    raise exception 'FALLO 4a: el alumno escribio como profe';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0e000000-0000-4000-8000-00000000000e', 'alumno', 'hola');
    raise exception 'FALLO 4b: el alumno escribio en la conversacion de otro';
  exception when others then if sqlerrm <> 'no_autorizado' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'hola');
    raise exception 'FALLO 4c: un profe que no es el responsable escribio';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
  perform public.conversacion_enviar('8b000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-00000000000e', 'profe', 'Hola Z');
end $$;
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'cito a otro',
      p_responde_a_id => '8b000000-0000-4000-8000-000000000001');
    raise exception 'FALLO 4d: cito un mensaje de otra conversacion';
  exception when others then if sqlerrm <> 'respuesta_invalida' then raise; end if;
  end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno');
    raise exception 'FALLO 4e: anon pudo llamar a conversacion_listar';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. RLS de lectura ----------------------------------------------------------
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare n integer;
begin
  select count(*) into n from public.conversaciones;
  if n <> 1 then raise exception 'FALLO 5a: el alumno ve % conversaciones', n; end if;
  select count(*) into n from public.conversacion_mensajes where alumno_id <> '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 5b: el alumno ve mensajes ajenos'; end if;
end $$;
reset role; select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 5c: otro profe ve los mensajes de X'; end if;
  begin
    perform public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'profe');
    raise exception 'FALLO 5d: otro profe listo la conversacion de X';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n < 2 then raise exception 'FALLO 5e: el responsable no ve los mensajes de X'; end if;
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0e000000-0000-4000-8000-00000000000e';
  if n <> 0 then raise exception 'FALLO 5f: A ve los mensajes de Z'; end if;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.conversaciones limit 1;
    raise exception 'FALLO 5g: anon leyo conversaciones';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. Anclas, períodos y alumno inactivo ------------------------------------
reset role; select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000004', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Me dolió la rodilla', p_dia_id => '2a000000-0000-4000-8000-000000000001',
    p_rutina_ejercicio_id => '4a000000-0000-4000-8000-000000000001');
  if v.nombre_ancla <> 'Press de banca (test)' or v.numero_semana <> 1 or v.numero_dia <> 1 then
    raise exception 'FALLO 6a: ancla mal armada %', v;
  end if;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'x',
      p_dia_id => '2a000000-0000-4000-8000-000000000000');
    raise exception 'FALLO 6b: anclo a un dia archivado';
  exception when others then if sqlerrm <> 'fuera_de_periodo' then raise; end if;
  end;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'x',
      p_rutina_ejercicio_id => '4a000000-0000-4000-8000-000000000001');
    raise exception 'FALLO 6c: ancla sin dia';
  exception when others then if sqlerrm <> 'ancla_invalida' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0d000000-0000-4000-8000-00000000000d');
do $$
begin
  -- Período vencido: directo sí.
  perform public.conversacion_enviar(gen_random_uuid(), '0d000000-0000-4000-8000-00000000000d', 'alumno', '¿Renovamos?');
end $$;
reset role; select pg_temp.correr_reloj('0d000000-0000-4000-8000-00000000000d');
select pg_temp.ser('0d000000-0000-4000-8000-00000000000d');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0d000000-0000-4000-8000-00000000000d', 'alumno', 'x',
      p_dia_id => '2b000000-0000-4000-8000-000000000001');
    raise exception 'FALLO 6d: Y anclo con el periodo vencido';
  exception when others then if sqlerrm <> 'fuera_de_periodo' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0f000000-0000-4000-8000-00000000000f');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0f000000-0000-4000-8000-00000000000f', 'alumno', 'hola');
    raise exception 'FALLO 6e: escribio un alumno inactivo';
  exception when others then if sqlerrm <> 'alumno_inactivo' then raise; end if;
  end;
end $$;

-- 7. Comentarios al guardar un entrenamiento (como la app: con la sesión del alumno)
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000001', 'Hoy terminé todo sin problemas');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, rutina_ejercicio_id, comentario)
  values ('6a000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001',
          '1a000000-0000-4000-8000-000000000001', '4a000000-0000-4000-8000-000000000001',
          'Me costaron mucho las últimas repeticiones');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, rutina_ejercicio_id, comentario, orden)
  values ('6a000000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000001',
          '1a000000-0000-4000-8000-000000000001', null, '   ', 2);
insert into public.sesion_bloques (id, sesion_id, rutina_bloque_id, nombre, modalidad, duracion_segundos, configuracion, firma, rondas, reps_extra, comentario)
  values ('7a000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001',
          '3a000000-0000-4000-8000-000000000002', 'AMRAP final', 'amrap', 600, '[]'::jsonb, 'test', 3, 0, 'AMRAP durísimo');
do $$
declare n integer; v record;
begin
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and origen <> 'mensaje';
  if n <> 3 then raise exception 'FALLO 7a: esperaba 3 comentarios, hay %', n; end if;

  for v in select * from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno')
           where origen <> 'mensaje' loop
    if v.origen = 'comentario_general' and v.texto <> 'Hoy terminé todo sin problemas' then
      raise exception 'FALLO 7b: general %', v.texto; end if;
    if v.origen = 'comentario_ejercicio' and (v.texto <> 'Me costaron mucho las últimas repeticiones'
       or v.nombre_ancla <> 'Press de banca (test)' or v.rutina_ejercicio_id <> '4a000000-0000-4000-8000-000000000001') then
      raise exception 'FALLO 7c: ejercicio %', v; end if;
    if v.origen = 'comentario_bloque' and (v.texto <> 'AMRAP durísimo' or v.nombre_ancla <> 'AMRAP final') then
      raise exception 'FALLO 7d: bloque %', v; end if;
  end loop;
end $$;
reset role;
do $$
begin
  if exists (
    select 1 from public.conversacion_mensajes m join public.sesion_ejercicios se on se.id = m.sesion_ejercicio_id
    where se.id = '6a000000-0000-4000-8000-000000000001' and m.created_at <> se.created_at
  ) then raise exception 'FALLO 7e: la fecha del comentario no es la de su fila'; end if;
  if exists (select 1 from public.conversacion_mensajes where texto is not null and origen <> 'mensaje' and archivado_at is null)
  then raise exception 'FALLO 7f: un comentario vigente tiene texto propio'; end if;
end $$;
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  -- Recién comentó al guardar y puede escribir igual (los comentarios no cuentan para el ritmo).
  perform public.conversacion_enviar('8a000000-0000-4000-8000-000000000005', '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Gracias');
end $$;

-- 8. Comentario editado y comentario largo -----------------------------------
update public.sesion_ejercicios set comentario = 'Me costaron, pero las terminé'
where id = '6a000000-0000-4000-8000-000000000001';
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000002', repeat('a', 2000));
do $$
declare v record;
begin
  select * into v from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno')
  where origen = 'comentario_ejercicio';
  if v.texto <> 'Me costaron, pero las terminé' then raise exception 'FALLO 8a: no refleja la edicion'; end if;
  select * into v from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno',
    p_dia_id => '2a000000-0000-4000-8000-000000000002');
  if char_length(v.texto) <> 2000 then raise exception 'FALLO 8b: comentario largo %', char_length(v.texto); end if;
end $$;

-- 9. Si la sincronización falla, la sesión se guarda igual y la reconciliación lo arregla
reset role;
select set_config('zz.falla', 'on', true);
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000003', 'Comentario que no llega al toque');
reset role;
select set_config('zz.falla', 'off', true);
do $$
begin
  if not exists (select 1 from public.sesiones where id = '5a000000-0000-4000-8000-000000000003') then
    raise exception 'FALLO 9a: la sesion no se guardo';
  end if;
  if exists (select 1 from public.conversacion_mensajes where sesion_id = '5a000000-0000-4000-8000-000000000003') then
    raise exception 'FALLO 9b: con la falla forzada no deberia haber renglon';
  end if;
end $$;
do $$
declare r jsonb;
begin
  r := public.conversacion_reconciliar_comentarios(false);
  if (r->>'creados')::int <> 1 or (r->>'retirados')::int <> 0 then raise exception 'FALLO 9c: %', r; end if;
  r := public.conversacion_reconciliar_comentarios(false);
  if (r->>'creados')::int <> 0 or (r->>'retirados')::int <> 0 then
    raise exception 'FALLO 9d: la reconciliacion no es idempotente %', r;
  end if;
end $$;

-- 10. Deshacer un guardado a medias (como el alumno): el comentario se retira
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
delete from public.sesiones where id = '5a000000-0000-4000-8000-000000000003';
reset role;
do $$
begin
  if exists (select 1 from public.conversacion_mensajes m
             where m.alumno_id = '0c000000-0000-4000-8000-00000000000c' and m.archivado_at is not null) then
    raise exception 'FALLO 10a: el guardado deshecho dejo un archivado';
  end if;
  if (select count(*) from public.conversacion_mensajes where origen = 'comentario_general'
      and alumno_id = '0c000000-0000-4000-8000-00000000000c') <> 2 then
    raise exception 'FALLO 10b: quedo el comentario del guardado deshecho';
  end if;
end $$;

-- 11. Reabrir el día (clave de servicio): quedan archivados y las citas siguen
select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v_coment uuid;
begin
  select id into v_coment from public.conversacion_mensajes where sesion_ejercicio_id = '6a000000-0000-4000-8000-000000000001';
  perform public.conversacion_enviar('8a000000-0000-4000-8000-000000000006', '0c000000-0000-4000-8000-00000000000c', 'profe',
    'La próxima bajamos el peso', p_responde_a_id => v_coment);
end $$;
reset role; select pg_temp.ser(null);
delete from public.sesiones where id = '5a000000-0000-4000-8000-000000000001';
do $$
declare v record; n integer;
begin
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and archivado_at is not null;
  if n <> 3 then raise exception 'FALLO 11a: esperaba 3 archivados, hay %', n; end if;
  if exists (select 1 from public.conversacion_mensajes where archivado_at is not null
             and (sesion_id is not null or sesion_ejercicio_id is not null or sesion_bloque_id is not null)) then
    raise exception 'FALLO 11b: un archivado conserva la FK';
  end if;
  select * into v from public.conversacion_vista(array['8a000000-0000-4000-8000-000000000006'::uuid]);
  if v.responde_a_texto <> 'Me costaron, pero las terminé' then
    raise exception 'FALLO 11c: la cita perdio el texto: %', v.responde_a_texto;
  end if;
end $$;
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000004', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000001', 'Ahora sí, corregido');
reset role;
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and origen = 'comentario_general' and archivado_at is null;
  if n <> 2 then raise exception 'FALLO 11d: generales vigentes % (el del dia 2 y el nuevo)', n; end if;
end $$;

-- 12. Estados de lectura y bandeja -------------------------------------------
-- Dentro de una transacción now() no avanza: todo lo de arriba tiene la misma
-- hora. Se corren las marcas de lectura una hora atrás para que haya "sin leer".
update public.conversaciones
set leida_alumno_at = now() - interval '1 hour', leida_profe_at = now() - interval '1 hour'
where alumno_id = '0c000000-0000-4000-8000-00000000000c';
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare c public.conversaciones;
begin
  select * into c from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if not (c.ultimo_del_profe_at > coalesce(c.leida_alumno_at, '-infinity')) then
    raise exception 'FALLO 12a: el alumno deberia tener algo sin leer';
  end if;
  perform public.conversacion_marcar_leida('0c000000-0000-4000-8000-00000000000c', 'alumno');
  select * into c from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if c.leida_alumno_at < c.ultimo_del_profe_at then raise exception 'FALLO 12b: no marco leida'; end if;
end $$;
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record; n integer := 0; vio_z boolean := false;
begin
  for v in select * from public.conversaciones_bandeja() loop
    n := n + 1;
    if v.alumno_id = '0e000000-0000-4000-8000-00000000000e' then vio_z := true; end if;
    if v.alumno_id = '0c000000-0000-4000-8000-00000000000c' and (v.sin_leer < 1 or (v.ultimo).id is null) then
      raise exception 'FALLO 12c: renglon de X %', v;
    end if;
  end loop;
  if vio_z then raise exception 'FALLO 12d: la bandeja de A muestra a Z'; end if;
  if n < 2 then raise exception 'FALLO 12e: la bandeja de A tiene % renglones', n; end if;
  perform public.conversacion_marcar_leida('0c000000-0000-4000-8000-00000000000c', 'profe');
  select b.sin_leer into n from public.conversaciones_bandeja() b where b.alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 12f: quedaron % sin leer', n; end if;
  if exists (select 1 from public.notificaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c'
             and tipo = 'mensaje_alumno' and leida_at is null) then
    raise exception 'FALLO 12g: quedo la notificacion pendiente';
  end if;
end $$;

-- 13. Orden y paginación ------------------------------------------------------
reset role;
insert into public.conversacion_mensajes (conversacion_id, alumno_id, autor, autor_admin_id, origen, texto, created_at)
select c.id, c.alumno_id, 'profe', '0a000000-0000-4000-8000-00000000000a', 'mensaje', 'Mensaje ' || g,
       now() - interval '1 day' + g * interval '1 second'
from public.conversaciones c, generate_series(1, 45) g
where c.alumno_id = '0c000000-0000-4000-8000-00000000000c';
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare
  pagina1 uuid[]; pagina2 uuid[]; total integer; primero record; anterior timestamptz := '-infinity';
  v record;
begin
  select count(*) into total from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  select array_agg(id) into pagina1 from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno');
  if array_length(pagina1, 1) <> 40 then raise exception 'FALLO 13a: primera pagina %', array_length(pagina1, 1); end if;
  for v in select * from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno') loop
    if v.created_at < anterior then raise exception 'FALLO 13b: desordenado'; end if;
    anterior := v.created_at;
  end loop;
  select * into primero from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno') limit 1;
  select array_agg(id) into pagina2 from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno',
    p_antes_at => primero.created_at, p_antes_id => primero.id, p_limite => 100);
  if pagina1 && pagina2 then raise exception 'FALLO 13c: las paginas se pisan'; end if;
  if array_length(pagina1, 1) + coalesce(array_length(pagina2, 1), 0) <> total then
    raise exception 'FALLO 13d: faltan mensajes (% + % de %)', array_length(pagina1, 1), array_length(pagina2, 1), total;
  end if;
end $$;

-- 14. Renovación de período: se archivan los días y la conversación sigue ----
reset role;
insert into public.periodos_archivados (id, alumno_id, numero)
  values ('1b000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 2);
update public.entrenamiento_dias set periodo_archivado_id = '1b000000-0000-4000-8000-000000000002'
where alumno_id = '0c000000-0000-4000-8000-00000000000c' and periodo_archivado_id is null;
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare antes uuid; despues uuid; n integer;
begin
  select id into antes from public.conversaciones;
  perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Nuevo período');
  select id into despues from public.conversaciones;
  if antes <> despues then raise exception 'FALLO 14a: cambio la conversacion'; end if;
  select count(*) into n from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno', p_limite => 100);
  if n < 50 then raise exception 'FALLO 14b: se perdio historial (% mensajes)', n; end if;
end $$;

-- 15. Cuenta doble (alumno y profe a la vez) ---------------------------------
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record;
begin
  select * into v from public.conversacion_enviar(gen_random_uuid(), '0a000000-0000-4000-8000-00000000000a', 'alumno', 'Como alumno');
  if v.autor <> 'alumno' or v.autor_admin_id is not null then raise exception 'FALLO 15a: %', v; end if;
  select * into v from public.conversacion_enviar(gen_random_uuid(), '0a000000-0000-4000-8000-00000000000a', 'profe', 'Como profe');
  if v.autor <> 'profe' or v.autor_admin_id <> '0a000000-0000-4000-8000-00000000000a' then raise exception 'FALLO 15b: %', v; end if;
end $$;

-- 16. Envoltorios de compatibilidad (pestañas y servidor viejos) -------------
reset role;
insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia)
  values ('2a000000-0000-4000-8000-000000000009', '0c000000-0000-4000-8000-00000000000c', 1, 1);
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v public.conversacion_mensajes; n integer;
begin
  v := public.enviar_mensaje_conversacion('2a000000-0000-4000-8000-000000000009', 'Desde la app vieja', 'alumno');
  select count(*) into n from public.conversacion_mensajes where texto = 'Desde la app vieja';
  if n <> 1 or v.dia_id <> '2a000000-0000-4000-8000-000000000009' then raise exception 'FALLO 16a'; end if;
  if v.conversacion_id <> (select id from public.conversaciones) then raise exception 'FALLO 16b: otra conversacion'; end if;
  perform public.marcar_conversacion_leida('2a000000-0000-4000-8000-000000000009', 'alumno');
end $$;
reset role;
do $$
begin
  if public.crear_mensajes_de_sesion('5a000000-0000-4000-8000-000000000004') <> 0 then
    raise exception 'FALLO 16c: crear_mensajes_de_sesion todavia copia';
  end if;
  if (select count(*) from public.conversacion_mensajes where texto = 'Ahora sí, corregido') <> 0 then
    raise exception 'FALLO 16d: hay una copia con el texto del comentario';
  end if;
end $$;

-- 16b. Reconciliación de comentarios agregados, vaciados y borrados con el trigger fallado
reset role;
insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia) values
  ('2a000000-0000-4000-8000-000000000004', '0c000000-0000-4000-8000-00000000000c', 1, 2),
  ('2a000000-0000-4000-8000-000000000005', '0c000000-0000-4000-8000-00000000000c', 1, 3);
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario) values
  ('5a000000-0000-4000-8000-000000000005', '0c000000-0000-4000-8000-00000000000c', '2a000000-0000-4000-8000-000000000004', null),
  ('5a000000-0000-4000-8000-000000000006', '0c000000-0000-4000-8000-00000000000c', '2a000000-0000-4000-8000-000000000005', 'Para borrar después');
-- (El alumno no puede editar `sesiones`: no hay policy de UPDATE. El comentario
-- general solo cambia del lado del servidor; el de un ejercicio sí lo puede
-- tocar el alumno, por la policy "alumno gestiona ejercicios de sus sesiones".)
-- a) El servidor agrega el comentario general después (de vacío a texto) y el trigger falla.
reset role;
select set_config('zz.falla', 'on', true);
select pg_temp.ser(null);
update public.sesiones set comentario = 'Lo agrego después' where id = '5a000000-0000-4000-8000-000000000005';
select set_config('zz.falla', 'off', true);
do $$
declare r jsonb;
begin
  if exists (select 1 from public.conversacion_mensajes where sesion_id = '5a000000-0000-4000-8000-000000000005') then
    raise exception 'FALLO 16b-a: con la falla no deberia haber renglon';
  end if;
  r := public.conversacion_reconciliar_comentarios(false);
  if (r->>'creados')::int <> 1 or (r->>'retirados')::int <> 0 then raise exception 'FALLO 16b-b: %', r; end if;
end $$;
-- El alumno comenta un ejercicio de esa sesión (sin falla: el renglón se crea al toque).
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, comentario)
  values ('6a000000-0000-4000-8000-000000000006', '5a000000-0000-4000-8000-000000000005',
          '1a000000-0000-4000-8000-000000000001', 'Ejercicio que después vacío');
reset role;
do $$
begin
  if not exists (select 1 from public.conversacion_mensajes where sesion_ejercicio_id = '6a000000-0000-4000-8000-000000000006') then
    raise exception 'FALLO 16b-c: el comentario del ejercicio no entro a la conversacion';
  end if;
end $$;
-- b) Con el trigger fallando: el servidor vacía el comentario general (no se puede
-- archivar) y el alumno vacía el de su ejercicio (no se puede retirar).
select set_config('zz.falla', 'on', true);
select pg_temp.ser(null);
update public.sesiones set comentario = '' where id = '5a000000-0000-4000-8000-000000000005';
reset role;
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
update public.sesion_ejercicios set comentario = '' where id = '6a000000-0000-4000-8000-000000000006';
reset role;
-- c) El profe reabre el otro día (clave de servicio) y el archivado falla: la sesión se borra igual.
select pg_temp.ser(null);
delete from public.sesiones where id = '5a000000-0000-4000-8000-000000000006';
select set_config('zz.falla', 'off', true);
do $$
declare r jsonb; n integer;
begin
  if exists (select 1 from public.sesiones where id = '5a000000-0000-4000-8000-000000000006') then
    raise exception 'FALLO 16b-d: la falla del archivado freno el borrado de la sesion';
  end if;
  if (select comentario from public.sesion_ejercicios where id = '6a000000-0000-4000-8000-000000000006') <> '' then
    raise exception 'FALLO 16b-e: la falla freno la edicion del alumno';
  end if;
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and origen <> 'mensaje' and archivado_at is null
    and sesion_id is null and sesion_ejercicio_id is null and sesion_bloque_id is null;
  if n <> 1 then raise exception 'FALLO 16b-f: esperaba 1 renglon huerfano, hay %', n; end if;
  r := public.conversacion_reconciliar_comentarios(false);
  if (r->>'creados')::int <> 0 or (r->>'retirados')::int <> 3 then raise exception 'FALLO 16b-g: %', r; end if;
  r := public.conversacion_reconciliar_comentarios(false);
  if (r->>'creados')::int <> 0 or (r->>'retirados')::int <> 0 then
    raise exception 'FALLO 16b-h: no es idempotente %', r;
  end if;
  -- Un comentario modificado (texto a otro texto) no necesita reconciliar:
  -- el renglón no tiene texto propio y se lee de la fuente (prueba 8).
end $$;

-- 16c. Fechas manipuladas desde la API: el renglón usa la hora real, no la que manda el cliente
reset role;
insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia)
  values ('2a000000-0000-4000-8000-000000000006', '0c000000-0000-4000-8000-00000000000c', 1, 4);
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario, created_at)
  values ('5a000000-0000-4000-8000-000000000007', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000006', 'Fecha futura', '2099-01-01 00:00+00');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, comentario, created_at)
  values ('6a000000-0000-4000-8000-000000000007', '5a000000-0000-4000-8000-000000000007',
          '1a000000-0000-4000-8000-000000000001', 'Fecha vieja', '2000-01-01 00:00+00');
reset role;
do $$
begin
  if exists (select 1 from public.conversacion_mensajes
             where (sesion_id = '5a000000-0000-4000-8000-000000000007' or sesion_ejercicio_id = '6a000000-0000-4000-8000-000000000007')
               and created_at <> now()) then
    raise exception 'FALLO 16c-a: el renglon tomo la fecha que mando el cliente';
  end if;
  if (select count(*) from public.conversacion_mensajes
      where sesion_id = '5a000000-0000-4000-8000-000000000007' or sesion_ejercicio_id = '6a000000-0000-4000-8000-000000000007') <> 2 then
    raise exception 'FALLO 16c-b: faltan los renglones';
  end if;
  if (select ultimo_mensaje_at from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c') > now() then
    raise exception 'FALLO 16c-c: la conversacion quedo con fecha futura';
  end if;
end $$;
-- Si el trigger falla y la reconciliación lo crea después, tampoco acepta una fecha futura.
select set_config('zz.falla', 'on', true);
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, comentario, created_at)
  values ('6a000000-0000-4000-8000-000000000008', '5a000000-0000-4000-8000-000000000007',
          '1a000000-0000-4000-8000-000000000001', 'Futuro reconciliado', '2099-01-01 00:00+00');
reset role;
select set_config('zz.falla', 'off', true);
do $$
begin
  perform public.conversacion_reconciliar_comentarios(false);
  if (select created_at from public.conversacion_mensajes where sesion_ejercicio_id = '6a000000-0000-4000-8000-000000000008') > now() then
    raise exception 'FALLO 16c-d: la reconciliacion acepto una fecha futura';
  end if;
end $$;

-- 16d. Eliminar un día (clave de servicio): la conversación sigue, los comentarios quedan
-- archivados y los mensajes de ese día pierden el día pero no se borran.
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  perform public.conversacion_enviar('8a000000-0000-4000-8000-000000000007', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Sobre el día 4', p_dia_id => '2a000000-0000-4000-8000-000000000006');
end $$;
reset role; select pg_temp.ser(null);
insert into public.rutina_bloques (id, alumno_id, nombre, orden, dia_id, modalidad) values
  ('3a000000-0000-4000-8000-000000000006', '0c000000-0000-4000-8000-00000000000c', 'Bloque día 4', 1,
   '2a000000-0000-4000-8000-000000000006', 'normal');
delete from public.entrenamiento_dias where id = '2a000000-0000-4000-8000-000000000006';
do $$
declare n integer;
begin
  if not exists (select 1 from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c') then
    raise exception 'FALLO 16d-a: eliminar un dia borro la conversacion';
  end if;
  if (select dia_id from public.conversacion_mensajes where id = '8a000000-0000-4000-8000-000000000007') is not null then
    raise exception 'FALLO 16d-b: el mensaje no perdio el dia borrado';
  end if;
  select count(*) into n from public.conversacion_mensajes
  where texto in ('Fecha futura', 'Fecha vieja', 'Futuro reconciliado') and archivado_at is not null and dia_id is null;
  if n <> 3 then
    raise exception 'FALLO 16d-c: esperaba 3 comentarios archivados del dia borrado, hay %: %', n,
      (select string_agg(format('%s/%s/arch=%s/dia=%s/ses=%s/se=%s', origen, coalesce(texto, '-'), archivado_at is not null,
         dia_id is not null, sesion_id is not null, sesion_ejercicio_id is not null), ' | ')
       from public.conversacion_mensajes
       where alumno_id = '0c000000-0000-4000-8000-00000000000c' and origen <> 'mensaje' and created_at = now());
  end if;
end $$;

-- 16e. Las funciones internas no se pueden llamar con sesión (ni como alumno ni como anon).
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare
  llamada text;
begin
  foreach llamada in array array[
    $q$select public.conversacion_texto(null::public.conversacion_mensajes)$q$,
    $q$select * from public.conversacion_vista(array[gen_random_uuid()])$q$,
    $q$select public.conversacion_verificar('0c000000-0000-4000-8000-00000000000c', 'alumno')$q$,
    $q$select public.conversacion_agregar_comentario('comentario_general', '0c000000-0000-4000-8000-00000000000c', null, now(), gen_random_uuid(), null, null, null, null, null, false)$q$,
    $q$select public.conversacion_retirar_comentario(gen_random_uuid(), 'x')$q$,
    $q$select public.conversacion_reconciliar_comentarios(false)$q$,
    $q$select public.crear_mensajes_de_sesion(gen_random_uuid())$q$
  ] loop
    begin
      execute llamada;
      raise exception 'FALLO 16e: authenticated pudo ejecutar %', llamada;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
set local role anon;
do $$
declare
  llamada text;
begin
  foreach llamada in array array[
    $q$select * from public.conversacion_enviar(gen_random_uuid(), gen_random_uuid(), 'alumno', 'x')$q$,
    $q$select public.conversacion_marcar_leida(gen_random_uuid(), 'alumno')$q$,
    $q$select * from public.conversaciones_bandeja()$q$,
    $q$select public.enviar_mensaje_conversacion(gen_random_uuid(), 'x', 'alumno')$q$,
    $q$select public.marcar_conversacion_leida(gen_random_uuid(), 'alumno')$q$
  ] loop
    begin
      execute llamada;
      raise exception 'FALLO 16e: anon pudo ejecutar %', llamada;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;

-- 16f. Reasignar un alumno a otro profe: el anterior pierde el acceso en el acto.
update public.alumnos set owner_admin_id = '0b000000-0000-4000-8000-00000000000b'
where id = '0c000000-0000-4000-8000-00000000000c';
select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare n integer;
begin
  select count(*) into n from public.conversaciones_bandeja() where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 16f-a: X sigue en la bandeja del profe anterior'; end if;
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 16f-b: el profe anterior ve % mensajes de X', n; end if;
  select count(*) into n from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 16f-c: el profe anterior ve la conversacion de X'; end if;
  begin
    perform public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'profe');
    raise exception 'FALLO 16f-d: el profe anterior listo la conversacion';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'hola');
    raise exception 'FALLO 16f-e: el profe anterior escribio';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
declare n integer;
begin
  select count(*) into n from public.conversaciones_bandeja() where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 1 then raise exception 'FALLO 16f-f: X no aparece en la bandeja del profe nuevo'; end if;
  select count(*) into n from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'profe', p_limite => 100);
  if n < 1 then raise exception 'FALLO 16f-g: el profe nuevo no ve el historial'; end if;
end $$;
reset role;
-- Un mensaje nuevo de X avisa al profe nuevo, no al anterior.
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$ begin
  perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Hola profe nuevo');
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.notificaciones where admin_id = '0a000000-0000-4000-8000-00000000000a'
             and alumno_id = '0c000000-0000-4000-8000-00000000000c' and tipo = 'mensaje_alumno' and leida_at is null) then
    raise exception 'FALLO 16f-h: el profe anterior sigue con avisos pendientes de X';
  end if;
  if not exists (select 1 from public.notificaciones where admin_id = '0b000000-0000-4000-8000-00000000000b'
                 and alumno_id = '0c000000-0000-4000-8000-00000000000c' and tipo = 'mensaje_alumno' and leida_at is null) then
    raise exception 'FALLO 16f-i: el profe nuevo no recibio el aviso';
  end if;
end $$;

-- 17. Borrar un alumno entero no rompe (cascadas + triggers) -----------------
delete from auth.users where id = '0d000000-0000-4000-8000-00000000000d';
delete from auth.users where id = '0c000000-0000-4000-8000-00000000000c';
do $$
begin
  if exists (select 1 from public.conversacion_mensajes
             where alumno_id in ('0c000000-0000-4000-8000-00000000000c', '0d000000-0000-4000-8000-00000000000d'))
     or exists (select 1 from public.conversaciones
             where alumno_id in ('0c000000-0000-4000-8000-00000000000c', '0d000000-0000-4000-8000-00000000000d')) then
    raise exception 'FALLO 17a: quedaron datos de alumnos borrados';
  end if;
end $$;

-- 18. El backfill no duplica al repetirse ------------------------------------
do $$
begin
  if (public.conversacion_reconciliar_comentarios(true)->>'creados')::int <> 0 then
    raise exception 'FALLO 18a: el backfill repetido creo renglones';
  end if;
end $$;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
