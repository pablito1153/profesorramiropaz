-- "Bajar de peso" pasa a llamarse "Descenso de peso". Solo cambia el nombre
-- visible: el slug sigue siendo 'bajar-de-peso' porque lo usan las URLs
-- (/nutricion/objetivos/bajar-de-peso), las fotos de public/objetivos/ y los
-- mapas por slug del código (íconos, plato por objetivo, sugerencia del IMC).
update public.nutricion_objetivos
set nombre = 'Descenso de peso'
where slug = 'bajar-de-peso';
