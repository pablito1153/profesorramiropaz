-- Gastos del admin (ver docs/superpowers/specs/2026-10-01-finanzas-gastos-design.md).
-- Espejo de finanzas_ingresos_extra: el Resumen resta lo gastado de lo cobrado.
-- Aditiva: el código anterior no conoce esta tabla.

create table public.finanzas_gastos (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admins(id) on delete cascade,
  fecha      date not null,
  monto      integer not null check (monto > 0),
  categoria  text not null check (categoria in (
    'alquiler', 'equipamiento', 'publicidad', 'colaboradores', 'software', 'impuestos', 'otros'
  )),
  nota       text check (nota is null or char_length(nota) between 1 and 120),
  created_at timestamptz not null default now(),
  -- "Otros" no dice nada por sí solo: la nota es obligatoria.
  constraint nota_requerida_si_otros check (categoria <> 'otros' or nota is not null)
);

create index finanzas_gastos_admin_fecha_idx on public.finanzas_gastos (admin_id, fecha);

alter table public.finanzas_gastos enable row level security;

create policy "admin gestiona sus propios gastos"
  on public.finanzas_gastos
  for all
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);
