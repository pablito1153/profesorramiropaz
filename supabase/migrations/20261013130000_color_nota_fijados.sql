-- Color de urgencia en la nota de un alumno fijado, como un semáforo para el
-- profe: rojo (hay que arrancar), naranja (arrancamos pero falta), amarillo
-- (vamos bien) y verde (listo). Null = sin color.
-- Aditiva. La policy existente (admin_id = auth.uid(), for all) cubre la
-- columna nueva; desfijar borra la fila y con ella el color.

alter table public.admin_alumnos_fijados
  add column if not exists nota_color text null;

alter table public.admin_alumnos_fijados drop constraint if exists admin_alumnos_fijados_nota_color_valido;
alter table public.admin_alumnos_fijados
  add constraint admin_alumnos_fijados_nota_color_valido
  check (nota_color is null or nota_color in ('rojo', 'naranja', 'amarillo', 'verde'));
