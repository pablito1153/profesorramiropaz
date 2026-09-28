-- Duración de la sesión de entrenamiento, medida con el cronómetro del alumno.
-- null = la sesión se guardó sin tocar "Empezar" (o es de antes de esta función).
-- Aditiva y compatible con el código anterior: nadie más lee ni escribe la columna.

alter table public.sesiones
  add column if not exists duracion_segundos integer
  constraint sesiones_duracion_rango check (duracion_segundos between 0 and 86400);
