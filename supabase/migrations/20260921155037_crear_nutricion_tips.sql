create table public.nutricion_tips (
  id         uuid primary key default gen_random_uuid(),
  categoria  text not null check (length(btrim(categoria)) > 0),
  titulo     text not null check (length(btrim(titulo)) > 0),
  contenido  text not null check (length(btrim(contenido)) > 0),
  orden      smallint not null default 0 check (orden >= 0),
  estado     text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index nutricion_tips_estado_orden_idx
  on public.nutricion_tips (estado, orden);

alter table public.nutricion_tips enable row level security;

create policy "alumnos leen tips publicados"
  on public.nutricion_tips for select to authenticated
  using (estado = 'publicada' and public.nutricion_es_alumno_activo());

create policy "admins gestionan tips nutricion"
  on public.nutricion_tips for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());
