-- Historial de mediciones de peso/altura para el seguimiento de IMC del
-- alumno. Cada carga (la primera o una "actualización" posterior) es una
-- fila nueva: nunca se pisa una medición anterior, así se conserva todo el
-- historial. El IMC "actual" es siempre la fila más reciente por
-- created_at. No se guarda el IMC ni su categoría acá — son valores
-- derivados de peso_kg/altura_cm (ver lib/imc.ts) y se recalculan en la
-- app, así que ajustar los rangos de clasificación no requiere tocar filas
-- viejas.

create table public.nutricion_mediciones_imc (
  id         uuid primary key default gen_random_uuid(),
  alumno_id  uuid not null references public.alumnos(id) on delete cascade,
  peso_kg    numeric(5, 2) not null check (peso_kg > 0 and peso_kg <= 400),
  altura_cm  numeric(5, 1) not null check (altura_cm > 0 and altura_cm <= 250),
  fecha      date not null default current_date,
  created_at timestamptz not null default now()
);

-- Cubre tanto "traer la última medición" (order by created_at desc limit 1)
-- como el historial completo de un alumno, siempre del más nuevo al más viejo.
create index nutricion_mediciones_imc_alumno_creado_idx
  on public.nutricion_mediciones_imc (alumno_id, created_at desc);

alter table public.nutricion_mediciones_imc enable row level security;

-- Solo el propio alumno activo, nunca otro alumno ni el admin (es
-- información personal, no una herramienta de gestión). Mismo patrón que
-- nutricion_agenda: auth.uid() decide quién es el dueño, nunca lo que
-- mande el cliente.
create policy "alumno lee sus propias mediciones de imc"
  on public.nutricion_mediciones_imc for select to authenticated
  using (auth.uid() = alumno_id and public.nutricion_es_alumno_activo());

-- Sin policy de UPDATE ni DELETE a propósito: el historial es inmutable,
-- "actualizar datos" desde la app siempre inserta una fila nueva.
create policy "alumno crea sus propias mediciones de imc"
  on public.nutricion_mediciones_imc for insert to authenticated
  with check (auth.uid() = alumno_id and public.nutricion_es_alumno_activo());
