-- La Agenda de Nutrición itera las categorías por `orden` para mostrar las
-- comidas del día de corrido. El orden original (desayuno, almuerzo,
-- merienda, cena, colación) dejaba la colación después de la cena, rompiendo
-- el modelo "planificar mi día" que persigue la Agenda. Se reordena a
-- desayuno → colación → almuerzo → merienda → cena.
update public.nutricion_categorias set orden = 1 where slug = 'desayuno';
update public.nutricion_categorias set orden = 2 where slug = 'colacion';
update public.nutricion_categorias set orden = 3 where slug = 'almuerzo';
update public.nutricion_categorias set orden = 4 where slug = 'merienda';
update public.nutricion_categorias set orden = 5 where slug = 'cena';
