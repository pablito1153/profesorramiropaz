-- El peso de una serie registrada pasa a ser opcional (2026-09-24).
--
-- Hasta hoy un kilo vacío se guardaba como 0: al 24/09, el 79% de las series
-- de los últimos 60 días tenían 0 kg en ejercicios con peso, y no hay forma de
-- distinguir "levantó 0" de "no lo cargó". Desde ahora vacío es NULL ("no
-- cargado") y 0 queda para un 0 real.
--
-- Sólo afloja una restricción: no cambia ningún dato (los ceros históricos
-- quedan como están, porque no se puede saber cuáles fueron vacíos) y el
-- código viejo, que siempre escribe un número, sigue funcionando igual. El
-- check `peso >= 0` sigue vigente para los valores cargados.

alter table public.sesion_series alter column peso drop not null;
