-- Lo que le sobró al admin cada mes, escrito a mano (pestaña Ahorro de Finanzas).
-- No sale de cuotas ni gastos: hay plata que la app no ve, y el número real lo
-- pone el profe. Una fila por admin y mes. Aditiva: el código anterior no la conoce.

create table public.finanzas_ahorros (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admins(id) on delete cascade,
  -- Siempre el día 1 del mes que se anota.
  mes        date not null check (extract(day from mes) = 1),
  -- Puede ser negativo: un mes en que faltó plata también se anota.
  monto      integer not null,
  nota       text check (nota is null or char_length(nota) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finanzas_ahorros_admin_mes_key unique (admin_id, mes)
);

alter table public.finanzas_ahorros enable row level security;

create policy "admin gestiona sus propios ahorros"
  on public.finanzas_ahorros
  for all
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);
