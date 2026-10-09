-- Escenario armado a mano para la parte de DATOS de la migración (unificar,
-- leer de forma conservadora, convertir copias, re-apuntar notificaciones).
-- Lo carga supabase/tests/ensayo.mjs ANTES de migrar, sobre el esquema viejo;
-- escenario-migracion-verificar.sql comprueba los valores exactos después.
--
-- P  profe     Q  alumno con dos conversaciones (una por día), algo sin leer de cada lado
-- R  alumno con una copia de comentario (≤ 10 min) y otro mensaje igual pero tardío

insert into auth.users (id, email) values
  ('9a000000-0000-4000-8000-000000000001', 'escenario-p@ejemplo.local'),
  ('9b000000-0000-4000-8000-000000000001', 'escenario-q@ejemplo.local'),
  ('9b000000-0000-4000-8000-000000000002', 'escenario-r@ejemplo.local');
insert into public.admins (id, nombre, email) values
  ('9a000000-0000-4000-8000-000000000001', 'Profe escenario', 'escenario-p@ejemplo.local');
insert into public.alumnos (id, nombre, email, owner_admin_id) values
  ('9b000000-0000-4000-8000-000000000001', 'Alumno Q', 'escenario-q@ejemplo.local', '9a000000-0000-4000-8000-000000000001'),
  ('9b000000-0000-4000-8000-000000000002', 'Alumno R', 'escenario-r@ejemplo.local', '9a000000-0000-4000-8000-000000000001');
insert into public.ejercicios (id, nombre) values ('9c000000-0000-4000-8000-000000000001', 'Ejercicio del escenario');

insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia) values
  ('9d000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001', 1, 1),
  ('9d000000-0000-4000-8000-000000000002', '9b000000-0000-4000-8000-000000000001', 1, 2),
  ('9d000000-0000-4000-8000-000000000003', '9b000000-0000-4000-8000-000000000002', 1, 1);
insert into public.rutina_bloques (id, alumno_id, nombre, orden, dia_id, modalidad) values
  ('9e000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000002', 'Bloque', 1,
   '9d000000-0000-4000-8000-000000000003', 'normal');
insert into public.rutina_ejercicios (id, alumno_id, ejercicio_id, series, repeticiones, orden, bloque_id) values
  ('9f000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000002',
   '9c000000-0000-4000-8000-000000000001', 3, '10', 1, '9e000000-0000-4000-8000-000000000001');

-- La sesión de R: un comentario de ejercicio con copia y otro sin copia.
insert into public.sesiones (id, alumno_id, dia_id, created_at) values
  ('a1000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000002',
   '9d000000-0000-4000-8000-000000000003', '2026-02-01 10:00:00+00');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, rutina_ejercicio_id, orden, comentario, created_at) values
  ('a2000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', '9c000000-0000-4000-8000-000000000001',
   '9f000000-0000-4000-8000-000000000001', 0, 'Me costó', '2026-02-01 10:00:01+00'),
  ('a2000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', '9c000000-0000-4000-8000-000000000001',
   null, 1, 'Sin copia', '2026-02-01 10:00:02+00');

insert into public.conversaciones
  (id, alumno_id, dia_id, created_at, ultimo_mensaje_at, ultimo_del_alumno_at, ultimo_del_profe_at, leida_alumno_at, leida_profe_at)
values
  -- Q, día 1: el alumno leyó al profe; el profe no leyó la pregunta.
  ('a3000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001', '9d000000-0000-4000-8000-000000000001',
   '2026-01-01 00:00+00', '2026-01-05 10:05+00', '2026-01-05 10:05+00', '2026-01-05 10:00+00', '2026-01-05 10:01+00', null),
  -- Q, día 2: el profe leyó al alumno; el alumno no leyó la respuesta.
  ('a3000000-0000-4000-8000-000000000002', '9b000000-0000-4000-8000-000000000001', '9d000000-0000-4000-8000-000000000002',
   '2026-01-02 00:00+00', '2026-01-06 10:00+00', '2026-01-04 10:00+00', '2026-01-06 10:00+00', null, '2026-01-04 12:00+00'),
  -- R: todo leído.
  ('a3000000-0000-4000-8000-000000000003', '9b000000-0000-4000-8000-000000000002', '9d000000-0000-4000-8000-000000000003',
   '2026-02-01 10:00:05+00', '2026-02-01 11:00+00', '2026-02-01 11:00+00', null, '2026-02-01 11:00+00', '2026-02-01 12:00+00');

insert into public.conversacion_mensajes
  (id, conversacion_id, alumno_id, dia_id, autor, autor_admin_id, texto, rutina_ejercicio_id, created_at)
values
  ('a4000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001',
   '9d000000-0000-4000-8000-000000000001', 'profe', '9a000000-0000-4000-8000-000000000001', 'Hola', null, '2026-01-05 10:00+00'),
  ('a4000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001',
   '9d000000-0000-4000-8000-000000000001', 'alumno', null, 'Pregunta', null, '2026-01-05 10:05+00'),
  ('a4000000-0000-4000-8000-000000000003', 'a3000000-0000-4000-8000-000000000002', '9b000000-0000-4000-8000-000000000001',
   '9d000000-0000-4000-8000-000000000002', 'alumno', null, 'Leído', null, '2026-01-04 10:00+00'),
  ('a4000000-0000-4000-8000-000000000004', 'a3000000-0000-4000-8000-000000000002', '9b000000-0000-4000-8000-000000000001',
   '9d000000-0000-4000-8000-000000000002', 'profe', '9a000000-0000-4000-8000-000000000001', 'Respuesta', null, '2026-01-06 10:00+00'),
  -- Copia del comentario (mismo texto, mismo ejercicio, 5 s después de la sesión).
  ('a4000000-0000-4000-8000-000000000005', 'a3000000-0000-4000-8000-000000000003', '9b000000-0000-4000-8000-000000000002',
   '9d000000-0000-4000-8000-000000000003', 'alumno', null, 'Me costó', '9f000000-0000-4000-8000-000000000001', '2026-02-01 10:00:05+00'),
  -- Mismo texto pero una hora después: un mensaje del alumno, no una copia.
  ('a4000000-0000-4000-8000-000000000006', 'a3000000-0000-4000-8000-000000000003', '9b000000-0000-4000-8000-000000000002',
   '9d000000-0000-4000-8000-000000000003', 'alumno', null, 'Me costó', '9f000000-0000-4000-8000-000000000001', '2026-02-01 11:00+00');

insert into public.notificaciones (id, admin_id, alumno_id, tipo, titulo, cuerpo, datos, created_at) values
  ('a5000000-0000-4000-8000-000000000001', '9a000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001',
   'mensaje_alumno', 'Alumno Q te escribió.', 'Pregunta',
   '{"conversacionId": "a3000000-0000-4000-8000-000000000001", "diaId": "9d000000-0000-4000-8000-000000000001", "numeroSemana": 1, "numeroDia": 1}',
   '2026-01-05 10:05+00'),
  ('a5000000-0000-4000-8000-000000000002', '9a000000-0000-4000-8000-000000000001', '9b000000-0000-4000-8000-000000000001',
   'mensaje_alumno', 'Alumno Q te escribió.', 'Otra',
   '{"conversacionId": "a3000000-0000-4000-8000-000000000002", "diaId": "9d000000-0000-4000-8000-000000000002", "numeroSemana": 1, "numeroDia": 2}',
   '2026-01-06 09:00+00');
