-- Pruebas de los mensajes editables. Corren después de las migraciones, en una
-- transacción que termina en rollback (ver mensajes_editables.mjs). Cada
-- bloque levanta 'FALLO …' si algo no da lo esperado.
--
-- A profe responsable de X y W     B otro profe (después responsable de X)
-- X alumno activo                  W alumno inactivo

create or replace function pg_temp.ser(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- Lleva un mensaje al pasado (para la ventana de 15 minutos).
create or replace function pg_temp.envejecer(p_id uuid, p_minutos integer) returns void language sql as $$
  update public.conversacion_mensajes set created_at = created_at - make_interval(mins => p_minutos) where id = p_id;
$$;

insert into auth.users (id, email) values
  ('0a000000-0000-4000-8000-00000000000a', 'test-profe-a@ejemplo.local'),
  ('0b000000-0000-4000-8000-00000000000b', 'test-profe-b@ejemplo.local'),
  ('0c000000-0000-4000-8000-00000000000c', 'test-alumno-x@ejemplo.local'),
  ('0f000000-0000-4000-8000-00000000000f', 'test-alumno-w@ejemplo.local');
insert into public.admins (id, nombre, email) values
  ('0a000000-0000-4000-8000-00000000000a', 'Profe A', 'test-profe-a@ejemplo.local'),
  ('0b000000-0000-4000-8000-00000000000b', 'Profe B', 'test-profe-b@ejemplo.local');
insert into public.alumnos (id, nombre, email, activo, owner_admin_id) values
  ('0c000000-0000-4000-8000-00000000000c', 'Alumno X', 'test-alumno-x@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a'),
  ('0f000000-0000-4000-8000-00000000000f', 'Alumno W', 'test-alumno-w@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a');

-- Mensajes de partida: uno del alumno X, uno del profe A, uno del alumno W.
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
select id from public.conversacion_enviar('8a000000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Hola profe, mañana no pudo ir');
select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
select id from public.conversacion_enviar('8a000000-0000-4000-8000-000000000002',
  '0c000000-0000-4000-8000-00000000000c', 'profe', 'Dale, lo pasamos al jueves',
  p_responde_a_id => '8a000000-0000-4000-8000-000000000001');
select pg_temp.ser('0f000000-0000-4000-8000-00000000000f');
select id from public.conversacion_enviar('8a000000-0000-4000-8000-000000000003',
  '0f000000-0000-4000-8000-00000000000f', 'alumno', 'Mensaje de W');
reset role;

-- 1. El alumno corrige su mensaje -------------------------------------------
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record;
begin
  select * into v from public.conversacion_editar('8a000000-0000-4000-8000-000000000001',
    '0c000000-0000-4000-8000-00000000000c', 'alumno', '  Hola profe, mañana no puedo ir  ');
  if v.texto <> 'Hola profe, mañana no puedo ir' or v.editado_at is null then
    raise exception 'FALLO 1a: la edicion no quedo %', v;
  end if;
end $$;
reset role;
do $$
declare v_cuerpo text;
begin
  select cuerpo into v_cuerpo from public.notificaciones
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and tipo = 'mensaje_alumno' and leida_at is null;
  if v_cuerpo is distinct from 'Hola profe, mañana no puedo ir' then
    raise exception 'FALLO 1b: el aviso al profe no muestra el texto corregido (%)', v_cuerpo;
  end if;
end $$;

-- 2. La cita del profe muestra el texto nuevo; el profe ve la marca ----------
select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record;
begin
  select * into v from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'profe',
    p_ids => array['8a000000-0000-4000-8000-000000000002'::uuid]);
  if v.responde_a_texto <> 'Hola profe, mañana no puedo ir' then
    raise exception 'FALLO 2a: la cita no se actualizo (%)', v.responde_a_texto;
  end if;
  if v.editado_at is not null then
    raise exception 'FALLO 2b: el mensaje del profe aparece editado sin estarlo';
  end if;
end $$;

-- 3. El profe corrige el suyo; el mismo texto no cuenta como edición --------
do $$
declare v record;
begin
  select * into v from public.conversacion_editar('8a000000-0000-4000-8000-000000000002',
    '0c000000-0000-4000-8000-00000000000c', 'profe', 'Dale, lo pasamos al jueves');
  if v.editado_at is not null then
    raise exception 'FALLO 3a: el mismo texto marco el mensaje como editado';
  end if;
  select * into v from public.conversacion_editar('8a000000-0000-4000-8000-000000000002',
    '0c000000-0000-4000-8000-00000000000c', 'profe', 'Dale, lo pasamos al viernes');
  if v.texto <> 'Dale, lo pasamos al viernes' or v.editado_at is null then
    raise exception 'FALLO 3b: la edicion del profe no quedo %', v;
  end if;
end $$;

-- 4. Nadie edita lo ajeno -----------------------------------------------------
do $$
begin
  -- El profe no edita el del alumno.
  begin
    perform public.conversacion_editar('8a000000-0000-4000-8000-000000000001',
      '0c000000-0000-4000-8000-00000000000c', 'profe', 'Otra cosa');
    raise exception 'FALLO 4a: el profe edito un mensaje del alumno';
  exception when others then
    if sqlerrm not like '%no_editable%' then raise; end if;
  end;
  -- Ni un mensaje de otro alumno pasándolo por la conversación de X.
  begin
    perform public.conversacion_editar('8a000000-0000-4000-8000-000000000003',
      '0c000000-0000-4000-8000-00000000000c', 'profe', 'Otra cosa');
    raise exception 'FALLO 4b: se edito un mensaje de otra conversacion';
  exception when others then
    if sqlerrm not like '%no_editable%' then raise; end if;
  end;
end $$;
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  begin
    perform public.conversacion_editar('8a000000-0000-4000-8000-000000000002',
      '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Otra cosa');
    raise exception 'FALLO 4c: el alumno edito un mensaje del profe';
  exception when others then
    if sqlerrm not like '%no_editable%' then raise; end if;
  end;
  -- Ni como profe de sí mismo.
  begin
    perform public.conversacion_editar('8a000000-0000-4000-8000-000000000001',
      '0c000000-0000-4000-8000-00000000000c', 'profe', 'Otra cosa');
    raise exception 'FALLO 4d: el alumno paso como profe';
  exception when others then
    if sqlerrm not like '%no_es_responsable%' then raise; end if;
  end;
end $$;
-- Y nadie puede escribir la tabla directo.
do $$
begin
  update public.conversacion_mensajes set texto = 'directo' where id = '8a000000-0000-4000-8000-000000000001';
  if exists (select 1 from public.conversacion_mensajes where texto = 'directo') then
    raise exception 'FALLO 4e: se pudo editar la tabla directo';
  end if;
exception when insufficient_privilege then null;
end $$;

-- 5. Texto inválido -----------------------------------------------------------
do $$
begin
  begin
    perform public.conversacion_editar('8a000000-0000-4000-8000-000000000001',
      '0c000000-0000-4000-8000-00000000000c', 'alumno', '   ');
    raise exception 'FALLO 5a: se dejo vacio un mensaje sin video ni peso';
  exception when others then
    if sqlerrm not like '%texto_invalido%' then raise; end if;
  end;
  begin
    perform public.conversacion_editar('8a000000-0000-4000-8000-000000000001',
      '0c000000-0000-4000-8000-00000000000c', 'alumno', repeat('a', 1001));
    raise exception 'FALLO 5b: se paso de 1000 caracteres';
  exception when others then
    if sqlerrm not like '%texto_invalido%' then raise; end if;
  end;
end $$;

-- 6. Pasados los 15 minutos ya no se edita -----------------------------------
reset role;
select pg_temp.envejecer('8a000000-0000-4000-8000-000000000001', 16);
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  perform public.conversacion_editar('8a000000-0000-4000-8000-000000000001',
    '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Tarde');
  raise exception 'FALLO 6: se edito despues de 15 minutos';
exception when others then
  if sqlerrm not like '%edicion_vencida%' then raise; end if;
end $$;

-- 7. Alumno pausado no edita --------------------------------------------------
reset role;
update public.alumnos set activo = false where id = '0f000000-0000-4000-8000-00000000000f';
select pg_temp.ser('0f000000-0000-4000-8000-00000000000f');
do $$
begin
  perform public.conversacion_editar('8a000000-0000-4000-8000-000000000003',
    '0f000000-0000-4000-8000-00000000000f', 'alumno', 'Cambio');
  raise exception 'FALLO 7: un alumno pausado edito';
exception when others then
  if sqlerrm not like '%alumno_inactivo%' then raise; end if;
end $$;

-- 8. Reasignado: el profe nuevo no edita lo que escribió el anterior ---------
reset role;
update public.alumnos set owner_admin_id = '0b000000-0000-4000-8000-00000000000b'
where id = '0c000000-0000-4000-8000-00000000000c';
select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
begin
  perform public.conversacion_editar('8a000000-0000-4000-8000-000000000002',
    '0c000000-0000-4000-8000-00000000000c', 'profe', 'Cambio');
  raise exception 'FALLO 8: el profe nuevo edito un mensaje del anterior';
exception when others then
  if sqlerrm not like '%no_editable%' then raise; end if;
end $$;

-- 9. La bandeja sigue armando el último mensaje (el tipo creció) -------------
reset role;
select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
declare v record;
begin
  select * into v from public.conversaciones_bandeja();
  if (v.ultimo).texto <> 'Dale, lo pasamos al viernes' or (v.ultimo).editado_at is null then
    raise exception 'FALLO 9: la bandeja no trae el ultimo con su edicion %', v.ultimo;
  end if;
end $$;
reset role;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
