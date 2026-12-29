-- Acceso a la app para pacientes de antropometría: Rami les crea la cuenta con
-- el mail, igual que a un alumno. La cuenta es una fila más de `alumnos`; el
-- paciente queda apuntando a ella y los PDFs no se mueven (se leen por los dos
-- lados, ver lib/antropometria.ts).
alter table public.alumnos
  add column solo_antropometria boolean not null default false;

comment on column public.alumnos.solo_antropometria is
  'Paciente de antropometría con acceso a la app, sin plan de entrenamiento. No cuenta como alumno en listas, Finanzas ni estadísticas. Se apaga solo al asignarle un período.';

alter table public.antropometria_clientes
  add column alumno_id uuid references public.alumnos(id) on delete set null;

-- Una cuenta es de un solo paciente.
create unique index antropometria_clientes_alumno_id_key
  on public.antropometria_clientes (alumno_id) where alumno_id is not null;

comment on column public.antropometria_clientes.alumno_id is
  'Cuenta de la app del paciente (null = no tiene). Si se borra la cuenta, el paciente y sus PDFs quedan.';
