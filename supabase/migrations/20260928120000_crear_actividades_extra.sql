-- Actividad física que el alumno hace por fuera de las rutinas del profe
-- (pádel, rugby, correr…), declarada por él. El profe la ve pero no la toca.
--
-- `tipo` es un código ('padel', 'rugby', 'otro'…): el catálogo con nombres e
-- íconos vive en lib/actividades-extra.ts, así sumar una actividad no pide
-- migración. `intensidad` es la percepción del alumno, 1 suave · 2 moderada ·
-- 3 alta · 4 muy alta, numérica para poder cruzarla con la duración más
-- adelante (carga semanal).
create table public.actividades_extra (
  id               uuid primary key default gen_random_uuid(),
  alumno_id        uuid not null references public.alumnos(id) on delete cascade,
  fecha            date not null,
  tipo             text not null check (tipo ~ '^[a-z][a-z0-9-]{0,39}$'),
  nombre           text check (nombre is null or length(btrim(nombre)) between 1 and 60),
  duracion_minutos smallint not null check (duracion_minutos between 1 and 1440),
  intensidad       smallint not null check (intensidad between 1 and 4),
  notas            text check (notas is null or length(notas) <= 280),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint actividades_extra_otro_con_nombre check (tipo <> 'otro' or nombre is not null)
);

create index actividades_extra_alumno_fecha_idx on public.actividades_extra (alumno_id, fecha desc);

alter table public.actividades_extra enable row level security;
revoke all on table public.actividades_extra from anon;

-- Sólo el propio alumno activo. El panel del profe lee con la service role
-- (después de verificar que es admin), como sesiones y rutinas: no hay
-- políticas para admins, y ningún admin puede escribir acá.
create policy "alumno lee sus actividades extra"
  on public.actividades_extra for select to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

-- La fecha no puede ser futura: se compara con el día de hoy en Argentina,
-- no con el del servidor (UTC), para que a las 23:30 "hoy" siga siendo hoy.
create policy "alumno registra sus actividades extra"
  on public.actividades_extra for insert to authenticated
  with check (
    (select auth.uid()) = alumno_id
    and public.nutricion_es_alumno_activo()
    and fecha <= (now() at time zone 'America/Argentina/Buenos_Aires')::date
  );

create policy "alumno edita sus actividades extra"
  on public.actividades_extra for update to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo())
  with check (
    (select auth.uid()) = alumno_id
    and public.nutricion_es_alumno_activo()
    and fecha <= (now() at time zone 'America/Argentina/Buenos_Aires')::date
  );

create policy "alumno borra sus actividades extra"
  on public.actividades_extra for delete to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());
