-- Biblioteca educativa de recetas. El contenido es global para el sistema:
-- los administradores comparten el mismo catálogo y los alumnos activos sólo
-- pueden consultar recetas publicadas.

create table public.nutricion_objetivos (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  nombre      text not null unique check (length(btrim(nombre)) > 0),
  descripcion text not null check (length(btrim(descripcion)) > 0),
  orden       smallint not null default 0 check (orden >= 0),
  created_at  timestamptz not null default now()
);

create table public.nutricion_categorias (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  nombre     text not null unique check (length(btrim(nombre)) > 0),
  orden      smallint not null default 0 check (orden >= 0),
  created_at timestamptz not null default now()
);

create table public.nutricion_etiquetas (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  nombre     text not null unique check (length(btrim(nombre)) > 0),
  orden      smallint not null default 0 check (orden >= 0),
  created_at timestamptz not null default now()
);

create table public.nutricion_recetas (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  nombre      text not null check (length(btrim(nombre)) > 0),
  descripcion text not null check (length(btrim(descripcion)) > 0),
  imagen_path text,
  estado      text not null default 'borrador'
              check (estado in ('borrador', 'publicada')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.nutricion_ingredientes (
  id        uuid primary key default gen_random_uuid(),
  receta_id uuid not null references public.nutricion_recetas(id) on delete cascade,
  nombre    text not null check (length(btrim(nombre)) > 0),
  orden     smallint not null check (orden > 0),
  unique (receta_id, orden)
);

create table public.nutricion_pasos (
  id          uuid primary key default gen_random_uuid(),
  receta_id   uuid not null references public.nutricion_recetas(id) on delete cascade,
  descripcion text not null check (length(btrim(descripcion)) > 0),
  orden       smallint not null check (orden > 0),
  unique (receta_id, orden)
);

create table public.nutricion_receta_objetivos (
  receta_id   uuid not null references public.nutricion_recetas(id) on delete cascade,
  objetivo_id uuid not null references public.nutricion_objetivos(id) on delete restrict,
  primary key (receta_id, objetivo_id)
);

create table public.nutricion_receta_categorias (
  receta_id    uuid not null references public.nutricion_recetas(id) on delete cascade,
  categoria_id uuid not null references public.nutricion_categorias(id) on delete restrict,
  primary key (receta_id, categoria_id)
);

create table public.nutricion_receta_etiquetas (
  receta_id   uuid not null references public.nutricion_recetas(id) on delete cascade,
  etiqueta_id uuid not null references public.nutricion_etiquetas(id) on delete restrict,
  primary key (receta_id, etiqueta_id)
);

create index nutricion_recetas_estado_updated_idx
  on public.nutricion_recetas (estado, updated_at desc);
create index nutricion_receta_objetivos_objetivo_idx
  on public.nutricion_receta_objetivos (objetivo_id, receta_id);
create index nutricion_receta_categorias_categoria_idx
  on public.nutricion_receta_categorias (categoria_id, receta_id);
create index nutricion_receta_etiquetas_etiqueta_idx
  on public.nutricion_receta_etiquetas (etiqueta_id, receta_id);

insert into public.nutricion_objetivos (slug, nombre, descripcion, orden) values
  ('bajar-de-peso', 'Bajar de peso', 'Ideas simples, saciantes y fáciles de sostener en el día a día.', 1),
  ('ganar-masa-muscular', 'Ganar masa muscular', 'Comidas completas para acompañar el entrenamiento y la recuperación.', 2),
  ('definicion', 'Definición', 'Opciones prácticas para organizar comidas variadas y equilibradas.', 3),
  ('mantenimiento', 'Mantenimiento', 'Recetas versátiles para mantener una alimentación cotidiana ordenada.', 4);

insert into public.nutricion_categorias (slug, nombre, orden) values
  ('desayuno', 'Desayuno', 1),
  ('almuerzo', 'Almuerzo', 2),
  ('merienda', 'Merienda', 3),
  ('cena', 'Cena', 4),
  ('colacion', 'Colación', 5);

insert into public.nutricion_etiquetas (slug, nombre, orden) values
  ('alta-proteina', 'Alta proteína', 1),
  ('bajas-calorias', 'Bajas calorías', 2),
  ('saciante', 'Saciante', 3),
  ('facil-preparacion', 'Fácil preparación', 4),
  ('economica', 'Económica', 5),
  ('pre-entreno', 'Pre-entreno', 6),
  ('post-entreno', 'Post-entreno', 7);

-- Helpers SECURITY DEFINER mínimos para evitar que las policies dependan de
-- permisos cruzados sobre admins/alumnos. No son RPC públicas.
create function public.nutricion_es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where id = (select auth.uid()));
$$;

create function public.nutricion_es_alumno_activo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.alumnos
    where id = (select auth.uid()) and activo = true
  );
$$;

revoke all on function public.nutricion_es_admin() from public, anon;
revoke all on function public.nutricion_es_alumno_activo() from public, anon;
grant execute on function public.nutricion_es_admin() to authenticated;
grant execute on function public.nutricion_es_alumno_activo() to authenticated;

alter table public.nutricion_objetivos enable row level security;
alter table public.nutricion_categorias enable row level security;
alter table public.nutricion_etiquetas enable row level security;
alter table public.nutricion_recetas enable row level security;
alter table public.nutricion_ingredientes enable row level security;
alter table public.nutricion_pasos enable row level security;
alter table public.nutricion_receta_objetivos enable row level security;
alter table public.nutricion_receta_categorias enable row level security;
alter table public.nutricion_receta_etiquetas enable row level security;

-- Catálogos: visibles para admins y alumnos activos; editables sólo por admins.
create policy "usuarios habilitados leen objetivos nutricion"
  on public.nutricion_objetivos for select to authenticated
  using (public.nutricion_es_admin() or public.nutricion_es_alumno_activo());
create policy "admins gestionan objetivos nutricion"
  on public.nutricion_objetivos for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "usuarios habilitados leen categorias nutricion"
  on public.nutricion_categorias for select to authenticated
  using (public.nutricion_es_admin() or public.nutricion_es_alumno_activo());
create policy "admins gestionan categorias nutricion"
  on public.nutricion_categorias for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "usuarios habilitados leen etiquetas nutricion"
  on public.nutricion_etiquetas for select to authenticated
  using (public.nutricion_es_admin() or public.nutricion_es_alumno_activo());
create policy "admins gestionan etiquetas nutricion"
  on public.nutricion_etiquetas for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "alumnos leen recetas publicadas"
  on public.nutricion_recetas for select to authenticated
  using (estado = 'publicada' and public.nutricion_es_alumno_activo());
create policy "admins gestionan recetas nutricion"
  on public.nutricion_recetas for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

-- Hijos y tablas puente heredan la visibilidad de su receta madre.
create policy "usuarios leen ingredientes permitidos"
  on public.nutricion_ingredientes for select to authenticated
  using (
    public.nutricion_es_admin() or
    (public.nutricion_es_alumno_activo() and exists (
      select 1 from public.nutricion_recetas r
      where r.id = receta_id and r.estado = 'publicada'
    ))
  );
create policy "admins gestionan ingredientes nutricion"
  on public.nutricion_ingredientes for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "usuarios leen pasos permitidos"
  on public.nutricion_pasos for select to authenticated
  using (
    public.nutricion_es_admin() or
    (public.nutricion_es_alumno_activo() and exists (
      select 1 from public.nutricion_recetas r
      where r.id = receta_id and r.estado = 'publicada'
    ))
  );
create policy "admins gestionan pasos nutricion"
  on public.nutricion_pasos for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "usuarios leen objetivos de recetas permitidas"
  on public.nutricion_receta_objetivos for select to authenticated
  using (
    public.nutricion_es_admin() or
    (public.nutricion_es_alumno_activo() and exists (
      select 1 from public.nutricion_recetas r
      where r.id = receta_id and r.estado = 'publicada'
    ))
  );
create policy "admins gestionan objetivos de recetas"
  on public.nutricion_receta_objetivos for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "usuarios leen categorias de recetas permitidas"
  on public.nutricion_receta_categorias for select to authenticated
  using (
    public.nutricion_es_admin() or
    (public.nutricion_es_alumno_activo() and exists (
      select 1 from public.nutricion_recetas r
      where r.id = receta_id and r.estado = 'publicada'
    ))
  );
create policy "admins gestionan categorias de recetas"
  on public.nutricion_receta_categorias for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

create policy "usuarios leen etiquetas de recetas permitidas"
  on public.nutricion_receta_etiquetas for select to authenticated
  using (
    public.nutricion_es_admin() or
    (public.nutricion_es_alumno_activo() and exists (
      select 1 from public.nutricion_recetas r
      where r.id = receta_id and r.estado = 'publicada'
    ))
  );
create policy "admins gestionan etiquetas de recetas"
  on public.nutricion_receta_etiquetas for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());

-- Guarda receta + relaciones + listas ordenadas en una única transacción.
create function public.guardar_nutricion_receta(
  p_id uuid,
  p_es_nueva boolean,
  p_slug text,
  p_nombre text,
  p_descripcion text,
  p_imagen_path text,
  p_estado text,
  p_objetivo_ids uuid[],
  p_categoria_ids uuid[],
  p_etiqueta_ids uuid[],
  p_ingredientes jsonb,
  p_pasos jsonb
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.nutricion_es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if p_es_nueva then
    insert into public.nutricion_recetas
      (id, slug, nombre, descripcion, imagen_path, estado)
    values
      (p_id, p_slug, btrim(p_nombre), btrim(p_descripcion), p_imagen_path, p_estado);
  else
    update public.nutricion_recetas
    set nombre = btrim(p_nombre),
        descripcion = btrim(p_descripcion),
        imagen_path = p_imagen_path,
        estado = p_estado,
        updated_at = now()
    where id = p_id;
    if not found then
      raise exception 'Receta inexistente' using errcode = 'P0002';
    end if;
  end if;

  delete from public.nutricion_receta_objetivos where receta_id = p_id;
  insert into public.nutricion_receta_objetivos (receta_id, objetivo_id)
    select p_id, item.id from unnest(p_objetivo_ids) as item(id);

  delete from public.nutricion_receta_categorias where receta_id = p_id;
  insert into public.nutricion_receta_categorias (receta_id, categoria_id)
    select p_id, item.id from unnest(p_categoria_ids) as item(id);

  delete from public.nutricion_receta_etiquetas where receta_id = p_id;
  insert into public.nutricion_receta_etiquetas (receta_id, etiqueta_id)
    select p_id, item.id from unnest(p_etiqueta_ids) as item(id);

  delete from public.nutricion_ingredientes where receta_id = p_id;
  insert into public.nutricion_ingredientes (receta_id, nombre, orden)
    select p_id, btrim(value), ordinality::smallint
    from jsonb_array_elements_text(p_ingredientes) with ordinality
    where length(btrim(value)) > 0;

  delete from public.nutricion_pasos where receta_id = p_id;
  insert into public.nutricion_pasos (receta_id, descripcion, orden)
    select p_id, btrim(value), ordinality::smallint
    from jsonb_array_elements_text(p_pasos) with ordinality
    where length(btrim(value)) > 0;

  return p_id;
end;
$$;

revoke all on function public.guardar_nutricion_receta(
  uuid, boolean, text, text, text, text, text, uuid[], uuid[], uuid[], jsonb, jsonb
) from public, anon;
grant execute on function public.guardar_nutricion_receta(
  uuid, boolean, text, text, text, text, text, uuid[], uuid[], uuid[], jsonb, jsonb
) to authenticated;

-- Bucket público siguiendo el patrón existente de ejercicio-media. Sólo se
-- aceptan WebP comprimidos; los nombres usan UUID y no revelan contenido.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nutricion-recetas', 'nutricion-recetas', true, 3145728, array['image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "lectura publica nutricion recetas"
  on storage.objects for select
  using (bucket_id = 'nutricion-recetas');

create policy "admins suben imagenes nutricion"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'nutricion-recetas' and public.nutricion_es_admin());

create policy "admins actualizan imagenes nutricion"
  on storage.objects for update to authenticated
  using (bucket_id = 'nutricion-recetas' and public.nutricion_es_admin())
  with check (bucket_id = 'nutricion-recetas' and public.nutricion_es_admin());

create policy "admins eliminan imagenes nutricion"
  on storage.objects for delete to authenticated
  using (bucket_id = 'nutricion-recetas' and public.nutricion_es_admin());
