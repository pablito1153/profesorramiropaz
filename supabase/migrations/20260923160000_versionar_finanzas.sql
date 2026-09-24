begin;

-- Finanzas se creó el 2026-09-10, antes de que existiera supabase/migrations/,
-- así que sus tablas vivían solamente en la base. Esto las versiona tal como
-- estaban (idempotente: en la base real no cambia nada). Los cambios de
-- modelo van en la migración siguiente.

create table if not exists public.finanzas_mensualidades (
  id             uuid primary key default gen_random_uuid(),
  admin_id       uuid not null references public.admins(id) on delete cascade,
  alumno_id      uuid not null references public.alumnos(id) on delete cascade,
  periodo_inicio date not null,
  monto          integer,
  estado_pago    text not null default 'pendiente'
                 check (estado_pago in ('pendiente', 'pagado')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (admin_id, alumno_id, periodo_inicio)
);

alter table public.finanzas_mensualidades enable row level security;

create table if not exists public.finanzas_ingresos_extra (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.admins(id) on delete cascade,
  concepto    text not null check (concepto in ('antropometria', 'otro')),
  descripcion text,
  cantidad    integer,
  monto       integer not null,
  fecha       date not null,
  created_at  timestamptz not null default now(),
  constraint descripcion_requerida_si_otro
    check (concepto <> 'otro' or (descripcion is not null and descripcion <> ''))
);

alter table public.finanzas_ingresos_extra enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'finanzas_mensualidades'
      and policyname = 'admin gestiona sus propias mensualidades'
  ) then
    create policy "admin gestiona sus propias mensualidades"
      on public.finanzas_mensualidades
      for all
      using (auth.uid() = admin_id)
      with check (auth.uid() = admin_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'finanzas_ingresos_extra'
      and policyname = 'admin gestiona sus propios ingresos extra'
  ) then
    create policy "admin gestiona sus propios ingresos extra"
      on public.finanzas_ingresos_extra
      for all
      using (auth.uid() = admin_id)
      with check (auth.uid() = admin_id);
  end if;
end $$;

commit;
