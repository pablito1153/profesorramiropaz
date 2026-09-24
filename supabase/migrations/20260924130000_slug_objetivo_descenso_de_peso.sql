-- El slug acompaña al nombre nuevo ("Descenso de peso"): la ruta pasa a ser
-- /nutricion/objetivos/descenso-de-peso. Las recetas apuntan al objetivo por
-- id (nutricion_receta_objetivos.objetivo_id), así que no se rompe ningún
-- vínculo. La ruta vieja redirige a la nueva desde next.config.ts.
update public.nutricion_objetivos
set slug = 'descenso-de-peso'
where slug = 'bajar-de-peso';
