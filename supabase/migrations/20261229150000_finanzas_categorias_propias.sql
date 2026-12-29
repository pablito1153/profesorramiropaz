-- Categorías de gasto propias de cada admin ("Ocio", "Mercadería"…), además de
-- las fijas de lib/finanzas-gastos.ts.
--
-- Un gasto con categoría propia lleva categoria = 'propia' y el id en
-- categoria_id: renombrarla cambia todos sus gastos y sacarla (archivada) no
-- toca ninguno. Aditiva: el código anterior nunca escribe 'propia'.

create table public.finanzas_categorias_gasto (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admins(id) on delete cascade,
  nombre     text not null check (nombre = btrim(nombre) and char_length(nombre) between 1 and 40),
  -- Sacada de la lista: no se ofrece para gastos nuevos, los viejos la conservan.
  archivada  boolean not null default false,
  created_at timestamptz not null default now(),
  -- Para la FK compuesta de abajo.
  constraint finanzas_categorias_gasto_admin_id_id_key unique (admin_id, id)
);

create unique index finanzas_categorias_gasto_nombre_idx
  on public.finanzas_categorias_gasto (admin_id, lower(nombre));

alter table public.finanzas_categorias_gasto enable row level security;

create policy "admin gestiona sus propias categorias de gasto"
  on public.finanzas_categorias_gasto
  for all
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);

alter table public.finanzas_gastos add column categoria_id uuid;

-- Compuesta: un gasto sólo puede usar categorías de su mismo admin.
alter table public.finanzas_gastos
  add constraint finanzas_gastos_categoria_propia_fkey
    foreign key (admin_id, categoria_id) references public.finanzas_categorias_gasto (admin_id, id);

create index finanzas_gastos_categoria_id_idx on public.finanzas_gastos (admin_id, categoria_id);

alter table public.finanzas_gastos drop constraint if exists finanzas_gastos_categoria_check;
alter table public.finanzas_gastos
  add constraint finanzas_gastos_categoria_check
    check (categoria in (
      'alquiler', 'equipamiento', 'publicidad', 'colaboradores', 'software', 'impuestos',
      'auto', 'muebles', 'otros', 'propia'
    )),
  add constraint finanzas_gastos_propia_con_id
    check ((categoria = 'propia') = (categoria_id is not null));
