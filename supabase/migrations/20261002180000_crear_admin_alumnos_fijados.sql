-- Alumnos fijados arriba de la lista del panel, por admin y en el orden que
-- cada uno elija arrastrando. Aditiva: el código anterior no conoce esta tabla.
--
-- La posición no es única a propósito: reordenar reescribe todas las filas del
-- admin de una vez (upsert por la clave primaria), y un índice único sobre la
-- posición chocaría a mitad de camino. Empates se desempatan por nombre en la app.

create table public.admin_alumnos_fijados (
  admin_id   uuid not null references public.admins(id) on delete cascade,
  alumno_id  uuid not null references public.alumnos(id) on delete cascade,
  posicion   integer not null check (posicion >= 0),
  created_at timestamptz not null default now(),
  primary key (admin_id, alumno_id)
);

-- La FK hacia alumnos busca por alumno al borrar uno.
create index admin_alumnos_fijados_alumno_idx on public.admin_alumnos_fijados (alumno_id);

alter table public.admin_alumnos_fijados enable row level security;

create policy "admin gestiona sus propios fijados"
  on public.admin_alumnos_fijados
  for all
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);
