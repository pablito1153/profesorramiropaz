-- Reasigna la receta que solo tenía "Definición" a "Mantenimiento" antes de borrar la categoría.
insert into public.nutricion_receta_objetivos (receta_id, objetivo_id)
values ('b55a7d8a-55c3-446c-8354-17109234e35d', '47702457-96b1-4492-b109-f82d251b236f')
on conflict do nothing;

-- Quita las asociaciones de recetas con "Definición" (FK es on delete restrict).
delete from public.nutricion_receta_objetivos
where objetivo_id = 'ff8692af-89bd-4003-8d07-418ea02523d3';

-- Borra la categoría.
delete from public.nutricion_objetivos
where id = 'ff8692af-89bd-4003-8d07-418ea02523d3';
