-- Alumnos de control: gente que entrena en el presencial y no usa la app. El
-- profe los carga solo para llevar el registro (lista, períodos, Finanzas).
-- Tienen cuenta de Auth (alumnos.id sigue atado a auth.users) pero con un
-- correo de relleno de un dominio reservado que nunca recibe nada
-- (lib/alumnos-control.ts) y la cuenta bloqueada desde que nace. A diferencia
-- de es_prueba, cuentan como alumnos reales en estadísticas y Finanzas.
alter table public.alumnos
  add column es_control boolean not null default false;

comment on column public.alumnos.es_control is
  'Alumno de control: sin acceso a la app (cuenta de Auth bloqueada, correo de relleno). Cuenta como alumno real; sólo se le apagan accesos y mails.';
