-- Parte B (comunicacion profe-alumno): fichas rapidas por ejercicio y por bloque
-- AMRAP/EMOM. Aditiva: dos columnas nullable con check; no toca datos existentes.
alter table public.sesion_ejercicios
  add column if not exists ficha text
  constraint sesion_ejercicios_ficha_check check (ficha in ('dolor', 'muy_pesado', 'muy_liviano', 'no_termine'));

alter table public.sesion_bloques
  add column if not exists ficha text
  constraint sesion_bloques_ficha_check check (ficha in ('dolor', 'muy_pesado', 'muy_liviano', 'no_termine'));
