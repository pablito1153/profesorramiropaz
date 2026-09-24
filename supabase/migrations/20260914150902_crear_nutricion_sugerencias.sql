-- Bandeja de sugerencias de recetas: el alumno propone nombre + ingredientes
-- (preparación opcional), el profe la revisa y, si le parece, la formaliza
-- como receta real (ver guardar_nutricion_receta) quedando enlazada acá.
-- No se normalizan ingredientes/pasos en tablas propias como sí hace
-- nutricion_recetas: es una bandeja de entrada liviana y descartable, no
-- necesita esa robustez.

create table public.nutricion_sugerencias (
  id           uuid primary key default gen_random_uuid(),
  alumno_id    uuid not null references public.alumnos(id) on delete cascade,
  nombre       text not null check (length(btrim(nombre)) > 0),
  ingredientes text[] not null check (array_length(ingredientes, 1) > 0),
  pasos        text[] not null default '{}',
  estado       text not null default 'pendiente'
               check (estado in ('pendiente', 'aceptada', 'rechazada')),
  -- Por qué se rechazó, o cualquier nota del profe para el alumno.
  nota_admin   text,
  -- Se completa cuando el profe la formaliza como receta real.
  receta_id    uuid references public.nutricion_recetas(id) on delete set null,
  created_at   timestamptz not null default now(),
  revisada_en  timestamptz
);

create index nutricion_sugerencias_alumno_idx
  on public.nutricion_sugerencias (alumno_id, created_at desc);
create index nutricion_sugerencias_estado_idx
  on public.nutricion_sugerencias (estado, created_at desc);

alter table public.nutricion_sugerencias enable row level security;

create policy "alumno lee sus propias sugerencias"
  on public.nutricion_sugerencias for select to authenticated
  using (auth.uid() = alumno_id and public.nutricion_es_alumno_activo());

create policy "alumno crea sus propias sugerencias"
  on public.nutricion_sugerencias for insert to authenticated
  with check (auth.uid() = alumno_id and public.nutricion_es_alumno_activo());

-- Solo puede retirar una sugerencia que todavía nadie revisó.
create policy "alumno borra su sugerencia pendiente"
  on public.nutricion_sugerencias for delete to authenticated
  using (auth.uid() = alumno_id and estado = 'pendiente');

create policy "admins gestionan sugerencias"
  on public.nutricion_sugerencias for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());
