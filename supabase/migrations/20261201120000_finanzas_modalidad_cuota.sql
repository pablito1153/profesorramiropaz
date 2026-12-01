-- Modalidad de cada cuota (presencial u online), para que el Resumen separe lo
-- cobrado por tipo de entrenamiento. Nullable: las cuotas existentes quedan "sin
-- modalidad" hasta que el profe las marque; las nuevas heredan la del alumno.
-- Aditiva: el código anterior no conoce la columna.

alter table public.finanzas_mensualidades
  add column if not exists modalidad text;

alter table public.finanzas_mensualidades
  drop constraint if exists finanzas_mensualidades_modalidad_check;

alter table public.finanzas_mensualidades
  add constraint finanzas_mensualidades_modalidad_check
    check (modalidad is null or modalidad in ('presencial', 'online'));
