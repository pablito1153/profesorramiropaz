-- Listas propias de alumnos por admin ("Por terminar", "Llamar esta semana"…):
-- chips extra al lado de los filtros fijos de la lista del panel. Cada admin
-- tiene las suyas, igual que los fijados. Aditiva: el código anterior no conoce
-- estas tablas.
--
-- Un alumno puede estar en varias listas. Sacarlo de una ("ya lo terminé") es
-- borrar su fila de miembros; borrar la lista se lleva sus miembros.

create table public.admin_listas_alumnos (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admins(id) on delete cascade,
  nombre     text not null check (char_length(btrim(nombre)) between 1 and 40),
  posicion   integer not null default 0 check (posicion >= 0),
  created_at timestamptz not null default now()
);

-- Dos listas del mismo admin no pueden llamarse igual (sin importar mayúsculas).
create unique index admin_listas_alumnos_nombre_key
  on public.admin_listas_alumnos (admin_id, lower(btrim(nombre)));

create table public.admin_listas_alumnos_miembros (
  lista_id   uuid not null references public.admin_listas_alumnos(id) on delete cascade,
  alumno_id  uuid not null references public.alumnos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (lista_id, alumno_id)
);

-- La FK hacia alumnos busca por alumno al borrar uno.
create index admin_listas_alumnos_miembros_alumno_idx
  on public.admin_listas_alumnos_miembros (alumno_id);

alter table public.admin_listas_alumnos enable row level security;
alter table public.admin_listas_alumnos_miembros enable row level security;

create policy "admin gestiona sus propias listas"
  on public.admin_listas_alumnos
  for all
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);

create policy "admin gestiona los miembros de sus listas"
  on public.admin_listas_alumnos_miembros
  for all
  using (exists (
    select 1 from public.admin_listas_alumnos l
    where l.id = lista_id and l.admin_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.admin_listas_alumnos l
    where l.id = lista_id and l.admin_id = (select auth.uid())
  ));
