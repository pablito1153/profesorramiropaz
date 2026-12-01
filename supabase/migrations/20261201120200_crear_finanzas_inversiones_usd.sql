-- Compras de dólares del admin, con la cotización a la que se compró cada una
-- (pestaña Dólares de Finanzas). Sirve para saber cuánto se invirtió en pesos y
-- cuánto ganó o perdió contra la cotización de hoy. Aditiva: el código anterior
-- no conoce esta tabla.

create table public.finanzas_inversiones_usd (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admins(id) on delete cascade,
  fecha      date not null,
  -- Dólares comprados.
  usd        numeric(12, 2) not null check (usd > 0),
  -- Pesos por dólar al momento de la compra.
  cotizacion numeric(12, 2) not null check (cotizacion > 0),
  nota       text check (nota is null or char_length(nota) between 1 and 120),
  created_at timestamptz not null default now()
);

create index finanzas_inversiones_usd_admin_fecha_idx
  on public.finanzas_inversiones_usd (admin_id, fecha);

alter table public.finanzas_inversiones_usd enable row level security;

create policy "admin gestiona sus propias inversiones usd"
  on public.finanzas_inversiones_usd
  for all
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);
