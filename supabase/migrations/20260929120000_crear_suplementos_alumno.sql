-- Rutina de suplementos del alumno: los que toma todos los días (creatina,
-- magnesio...). No es una carga por día: la rutina se arma una vez y la
-- agenda la muestra en cada día como recordatorio. Cada suplemento apunta a
-- su ficha (nutricion_tips, sección 'suplementacion'); la nota es un texto
-- libre que escribe el propio alumno (ej. "5 g con el desayuno"), nunca una
-- dosis calculada por la app.

create table public.nutricion_suplementos_alumno (
  id         uuid primary key default gen_random_uuid(),
  alumno_id  uuid not null references public.alumnos(id) on delete cascade,
  tip_id     uuid not null references public.nutricion_tips(id) on delete cascade,
  nota       text check (nota is null or char_length(nota) <= 60),
  created_at timestamptz not null default now(),
  unique (alumno_id, tip_id)
);

alter table public.nutricion_suplementos_alumno enable row level security;

-- Sólo el propio alumno activo (como la agenda): auth.uid() decide el dueño.
create policy "alumno lee su rutina de suplementos"
  on public.nutricion_suplementos_alumno for select to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

create policy "alumno borra de su rutina de suplementos"
  on public.nutricion_suplementos_alumno for delete to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

-- El insert valida acá (no sólo en la app) que la ficha sea de Suplementación
-- y esté publicada.
create policy "alumno agrega a su rutina de suplementos"
  on public.nutricion_suplementos_alumno for insert to authenticated
  with check (
    (select auth.uid()) = alumno_id
    and public.nutricion_es_alumno_activo()
    and exists (
      select 1 from public.nutricion_tips t
      where t.id = nutricion_suplementos_alumno.tip_id
        and t.seccion = 'suplementacion'
        and t.estado = 'publicada'
    )
  );
