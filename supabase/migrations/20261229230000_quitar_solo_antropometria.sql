-- Quien recibe acceso a la app desde Pacientes es un alumno completo, así que la
-- marca de 2.65 no se usa más. Aplicar DESPUÉS de publicar la 2.66: la versión
-- anterior todavía lee esta columna.
alter table public.alumnos drop column solo_antropometria;
