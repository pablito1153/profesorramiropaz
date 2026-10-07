-- Mensaje previo del profe para cada día: lo que el alumno lee antes de
-- empezar. Es texto libre del profe, opcional (null = sin mensaje) y no lleva
-- estado de lectura. Aditiva: no toca datos existentes. Las plantillas de día
-- no tienen esta columna a propósito.

alter table public.entrenamiento_dias
  add column if not exists mensaje_previo text null;

alter table public.entrenamiento_dias
  drop constraint if exists entrenamiento_dias_mensaje_previo_largo;
alter table public.entrenamiento_dias
  add constraint entrenamiento_dias_mensaje_previo_largo
  check (mensaje_previo is null or char_length(mensaje_previo) <= 1000);
