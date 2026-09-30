-- "Novedades" versionadas del área del alumno (lib/novedades.ts): la última
-- versión de la presentación de novedades que el alumno vio u omitió.
--
-- null = nunca vio ninguna. Los alumnos que ya existían quedan en null a
-- propósito: son los que tienen que ver la presentación de la actualización.
-- Los que se crean de acá en adelante nacen con la versión vigente (la pone
-- `crearAlumno` en lib/alumnos.ts), así no la ven como si fuera una novedad.
--
-- Sin política nueva: igual que `mensaje_periodo_visto`, la escribe una server
-- action con la service role filtrando por el id de la sesión
-- (`marcarNovedadesVistasAction`); el alumno sigue teniendo sólo SELECT sobre
-- su fila.
alter table public.alumnos
  add column novedades_vistas text;

comment on column public.alumnos.novedades_vistas is
  'Última versión de novedades (lib/novedades.ts) que el alumno vio u omitió; null = ninguna.';
