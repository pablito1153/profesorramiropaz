-- Agenda nutricional: el alumno planifica qué receta quiere comer en cada
-- categoría de comida, día por día. Cada receta planificada es una fila
-- independiente (no hay unique en alumno+fecha+categoria): a futuro un mismo
-- desayuno podría tener más de una receta (ej. omelette + fruta + café). No
-- se duplica nombre/imagen/etiquetas acá: todo sale de un join a
-- nutricion_recetas.

create table public.nutricion_agenda (
  id           uuid primary key default gen_random_uuid(),
  alumno_id    uuid not null references public.alumnos(id) on delete cascade,
  fecha        date not null,
  categoria_id uuid not null references public.nutricion_categorias(id) on delete restrict,
  receta_id    uuid not null references public.nutricion_recetas(id) on delete cascade,
  created_at   timestamptz not null default now(),
  -- Evita cargar la misma receta duplicada en el mismo slot exacto; no
  -- impide varias recetas distintas en la misma categoría/día.
  unique (alumno_id, fecha, categoria_id, receta_id)
);

-- Cubre tanto "traer el mes completo" (alumno_id + rango de fecha) como
-- "traer un día y categoría puntual": el índice del unique de arriba ya
-- arranca con (alumno_id, fecha, categoria_id), así que no hace falta un
-- segundo índice para ese caso.
create index nutricion_agenda_alumno_fecha_idx
  on public.nutricion_agenda (alumno_id, fecha);

alter table public.nutricion_agenda enable row level security;

-- Solo el propio alumno activo, nunca el admin (la agenda es personal, no
-- una herramienta de gestión) ni otro alumno. auth.uid() decide quién es el
-- dueño, nunca lo que mande el cliente.
create policy "alumno lee su propia agenda"
  on public.nutricion_agenda for select to authenticated
  using (auth.uid() = alumno_id and public.nutricion_es_alumno_activo());

create policy "alumno borra su propia agenda"
  on public.nutricion_agenda for delete to authenticated
  using (auth.uid() = alumno_id and public.nutricion_es_alumno_activo());

-- El insert además valida acá (no solo en la app) que la receta esté
-- publicada y que la categoría elegida sea una de las suyas reales.
create policy "alumno crea en su propia agenda"
  on public.nutricion_agenda for insert to authenticated
  with check (
    auth.uid() = alumno_id
    and public.nutricion_es_alumno_activo()
    and exists (
      select 1 from public.nutricion_recetas r
      where r.id = nutricion_agenda.receta_id and r.estado = 'publicada'
    )
    and exists (
      select 1 from public.nutricion_receta_categorias rc
      where rc.receta_id = nutricion_agenda.receta_id
        and rc.categoria_id = nutricion_agenda.categoria_id
    )
  );
