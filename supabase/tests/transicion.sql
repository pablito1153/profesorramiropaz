-- Transición: el código anterior (las funciones EXACTAS de producción, de
-- supabase/respaldo/funciones-antes-de-conversacion-unica.sql) sigue andando
-- entre cada archivo de la migración, y al final no queda nada duplicado.
-- Lo corre supabase/tests/ensayo.mjs en una base aparte: cada bloque separado
-- por "-- @aplicar N" se ejecuta, y en ese punto se aplica el archivo N.
-- Fallan con 'FALLO transicion …'.

create or replace function pg_temp.ser(p_uid uuid) returns void language plpgsql as $$
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '', false);
    perform set_config('role', 'postgres', false);
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;

insert into auth.users (id, email) values
  ('7a000000-0000-4000-8000-000000000001', 'transicion-profe@ejemplo.local'),
  ('7b000000-0000-4000-8000-000000000001', 'transicion-alumno@ejemplo.local');
insert into public.admins (id, nombre, email) values
  ('7a000000-0000-4000-8000-000000000001', 'Profe transición', 'transicion-profe@ejemplo.local');
insert into public.alumnos (id, nombre, email, owner_admin_id, periodo_inicio, periodo_fin) values
  ('7b000000-0000-4000-8000-000000000001', 'Alumno transición', 'transicion-alumno@ejemplo.local',
   '7a000000-0000-4000-8000-000000000001', current_date - 10, current_date + 30);
insert into public.ejercicios (id, nombre) values ('7c000000-0000-4000-8000-000000000001', 'Ejercicio transición');
insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia) values
  ('7d000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-000000000001', 1, 1);
insert into public.rutina_bloques (id, alumno_id, nombre, orden, dia_id, modalidad) values
  ('7e000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-000000000001', 'Bloque', 1,
   '7d000000-0000-4000-8000-000000000001', 'normal');
insert into public.rutina_ejercicios (id, alumno_id, ejercicio_id, series, repeticiones, orden, bloque_id) values
  ('7f000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-000000000001',
   '7c000000-0000-4000-8000-000000000001', 3, '10', 1, '7e000000-0000-4000-8000-000000000001');

-- @aplicar 1
-- Después del archivo 1: la app vieja manda un mensaje del día como siempre.
select pg_temp.ser('7b000000-0000-4000-8000-000000000001');
select public.enviar_mensaje_conversacion('7d000000-0000-4000-8000-000000000001', 'Antes del archivo 2', 'alumno');
select pg_temp.ser(null);
update public.conversacion_mensajes set created_at = created_at - interval '1 minute';

-- @aplicar 2
-- Después del archivo 2: la app vieja guarda un entrenamiento con comentarios
-- (los triggers nuevos no pueden crear el renglón todavía: avisan y el guardado
-- sigue) y el servidor viejo copia el comentario del ejercicio como siempre.
select pg_temp.ser('7b000000-0000-4000-8000-000000000001');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('70000000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-000000000001',
          '7d000000-0000-4000-8000-000000000001', 'Comentario general en la transición');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, rutina_ejercicio_id, comentario)
  values ('71000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001',
          '7c000000-0000-4000-8000-000000000001', '7f000000-0000-4000-8000-000000000001', 'Comentario de ejercicio en la transición');
select pg_temp.ser(null);
do $$
begin
  if not exists (select 1 from public.sesiones where id = '70000000-0000-4000-8000-000000000001') then
    raise exception 'FALLO transicion 1: no se guardo el entrenamiento entre los archivos 2 y 3';
  end if;
  if public.crear_mensajes_de_sesion('70000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'FALLO transicion 2: el servidor viejo no pudo copiar el comentario';
  end if;
end $$;
-- La copia vieja también cuenta para el ritmo de 15 s de la función vieja: se
-- corre el reloj de todo, y el de la sesión un poco más, para que la copia
-- siga quedando dentro de los 10 minutos posteriores a la sesión (como en la realidad).
update public.sesiones set created_at = created_at - interval '2 minutes' where id = '70000000-0000-4000-8000-000000000001';
update public.conversacion_mensajes set created_at = created_at - interval '1 minute' where autor = 'alumno';
select pg_temp.ser('7b000000-0000-4000-8000-000000000001');
select public.enviar_mensaje_conversacion('7d000000-0000-4000-8000-000000000001', 'Entre el archivo 2 y el 3', 'alumno');
select pg_temp.ser(null);
update public.conversacion_mensajes set created_at = created_at - interval '1 minute' where origen = 'mensaje' and autor = 'alumno';

-- @aplicar 3
-- Después del archivo 3: una sola conversación, todo adentro y nada duplicado.
do $$
declare n integer;
begin
  select count(*) into n from public.conversaciones where alumno_id = '7b000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'FALLO transicion 3: % conversaciones', n; end if;
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '7b000000-0000-4000-8000-000000000001' and origen = 'mensaje';
  if n <> 2 then raise exception 'FALLO transicion 4: esperaba los 2 mensajes directos, hay %', n; end if;
  select count(*) into n from public.conversacion_mensajes where sesion_ejercicio_id = '71000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'FALLO transicion 5: el comentario del ejercicio tiene % renglones', n; end if;
  if exists (select 1 from public.conversacion_mensajes where texto = 'Comentario de ejercicio en la transición') then
    raise exception 'FALLO transicion 6: quedo la copia del comentario con texto propio';
  end if;
  select count(*) into n from public.conversacion_mensajes where sesion_id = '70000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'FALLO transicion 7: el comentario general tiene % renglones', n; end if;
end $$;
-- La app vieja (envoltorio) sigue mandando, a la conversación única.
select pg_temp.ser('7b000000-0000-4000-8000-000000000001');
select public.enviar_mensaje_conversacion('7d000000-0000-4000-8000-000000000001', 'Después del archivo 3', 'alumno');
select pg_temp.ser(null);
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes m
  join public.conversaciones c on c.id = m.conversacion_id
  where m.alumno_id = '7b000000-0000-4000-8000-000000000001' and m.origen = 'mensaje';
  if n <> 3 then raise exception 'FALLO transicion 8: esperaba 3 mensajes en la conversacion unica, hay %', n; end if;
  if public.crear_mensajes_de_sesion('70000000-0000-4000-8000-000000000001') <> 0 then
    raise exception 'FALLO transicion 9: crear_mensajes_de_sesion todavia copia';
  end if;
end $$;

select 'TRANSICION OK' as transicion;
