-- Última vez que el alumno abrió la app, haya entrenado o no. La escribe el
-- proxy (proxy.ts) con la service role, como mucho una vez cada 5 minutos; el
-- alumno sigue teniendo sólo SELECT sobre su fila. null = todavía no se
-- registró ninguna conexión (los alumnos existentes arrancan así).
alter table public.alumnos
  add column ultima_conexion timestamptz;

comment on column public.alumnos.ultima_conexion is
  'Última vez que el alumno abrió la app (la registra proxy.ts, con tope de una escritura cada 5 min); null = sin registrar.';
