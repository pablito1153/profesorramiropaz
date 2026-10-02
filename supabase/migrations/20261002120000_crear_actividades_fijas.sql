-- Actividades fijas: lo que el alumno hace todas las semanas por fuera de las
-- rutinas del profe ("rugby martes y jueves, 2 h"). Se carga una vez y se va
-- anotando sola en `actividades_extra`, un día por vez, a medida que llegan.
--
-- No hay cron: la función `anotar_actividades_fijas` completa los días que
-- faltan cada vez que el servidor lee las actividades de un alumno (Historial
-- o la ficha del profe). `anotada_hasta` es el último día ya revisado; por eso
-- un día que el alumno borra no vuelve a aparecer.

create table public.actividades_fijas (
  id               uuid primary key default gen_random_uuid(),
  alumno_id        uuid not null references public.alumnos(id) on delete cascade,
  tipo             text not null check (tipo ~ '^[a-z][a-z0-9-]{0,39}$'),
  nombre           text check (nombre is null or length(btrim(nombre)) between 1 and 60),
  -- Días de la semana como `isodow`: 1 = lunes … 7 = domingo.
  dias_semana      smallint[] not null check (
    cardinality(dias_semana) between 1 and 7
    and dias_semana <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  duracion_minutos smallint not null check (duracion_minutos between 1 and 1440),
  intensidad       smallint not null check (intensidad between 1 and 4),
  -- Arranca en ayer: si se crea un martes con el martes elegido, ese día ya entra.
  anotada_hasta    date not null default ((now() at time zone 'America/Argentina/Buenos_Aires')::date - 1),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint actividades_fijas_otro_con_nombre check (tipo <> 'otro' or nombre is not null)
);

create index actividades_fijas_alumno_idx on public.actividades_fijas (alumno_id);

alter table public.actividades_fijas enable row level security;
revoke all on table public.actividades_fijas from anon;

-- El alumno no elige `anotada_hasta` (ni al crear ni al editar): si pudiera
-- moverla para atrás, se volverían a anotar días que ya borró.
revoke insert, update on table public.actividades_fijas from authenticated;
grant insert (alumno_id, tipo, nombre, dias_semana, duracion_minutos, intensidad)
  on table public.actividades_fijas to authenticated;
grant update (tipo, nombre, dias_semana, duracion_minutos, intensidad, updated_at)
  on table public.actividades_fijas to authenticated;

-- Igual que `actividades_extra`: sólo el propio alumno activo. El profe lee
-- con la service role.
create policy "alumno lee sus actividades fijas"
  on public.actividades_fijas for select to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

create policy "alumno crea sus actividades fijas"
  on public.actividades_fijas for insert to authenticated
  with check ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

create policy "alumno edita sus actividades fijas"
  on public.actividades_fijas for update to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo())
  with check ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

create policy "alumno borra sus actividades fijas"
  on public.actividades_fijas for delete to authenticated
  using ((select auth.uid()) = alumno_id and public.nutricion_es_alumno_activo());

-- Cada día anotado solo apunta a su actividad fija (null = cargado a mano).
-- Si se borra la fija, lo ya anotado queda en el historial.
alter table public.actividades_extra
  add column actividad_fija_id uuid references public.actividades_fijas(id) on delete set null;

-- Red de seguridad: una fija no anota dos veces el mismo día. Los null
-- (cargadas a mano) no chocan entre sí.
create unique index actividades_extra_fija_fecha_key on public.actividades_extra (actividad_fija_id, fecha);

-- Lo mismo que arriba para `actividad_fija_id`: sólo lo escribe la función.
-- Las columnas que siguen permitidas son exactamente las que usan las
-- acciones de la app (app/entrenamientos/historial/actividades-actions.ts).
revoke insert, update on table public.actividades_extra from authenticated;
grant insert (alumno_id, fecha, tipo, nombre, duracion_minutos, intensidad, notas)
  on table public.actividades_extra to authenticated;
grant update (fecha, tipo, nombre, duracion_minutos, intensidad, notas, updated_at)
  on table public.actividades_extra to authenticated;

-- Anota en `actividades_extra` los días de las actividades fijas de un alumno
-- que llegaron desde la última vez (hasta hoy en Argentina, inclusive) y mueve
-- `anotada_hasta`. Con el alumno inactivo no anota nada pero avanza igual: al
-- reactivarlo no aparecen semanas del período inactivo.
--
-- El `for update` hace que dos lecturas simultáneas se turnen: la segunda
-- espera, y su insert (una sentencia nueva, con la foto de la base ya
-- actualizada) no encuentra días pendientes.
--
-- `security definer` porque escribe columnas que el alumno no puede tocar.
-- Sólo la llama el servidor con la service role, después de verificar quién
-- es (lib/actividades-extra-server.ts).
create function public.anotar_actividades_fijas(p_alumno_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hoy    date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_activo boolean;
begin
  select a.activo into v_activo from public.alumnos a where a.id = p_alumno_id;
  if v_activo is null then
    return;
  end if;

  perform 1
    from public.actividades_fijas f
   where f.alumno_id = p_alumno_id and f.anotada_hasta < v_hoy
     for update;

  if v_activo then
    insert into public.actividades_extra
      (alumno_id, fecha, tipo, nombre, duracion_minutos, intensidad, actividad_fija_id)
    select f.alumno_id, d.dia::date, f.tipo, f.nombre, f.duracion_minutos, f.intensidad, f.id
      from public.actividades_fijas f
     cross join lateral pg_catalog.generate_series(
       (f.anotada_hasta + 1)::timestamp, v_hoy::timestamp, interval '1 day'
     ) as d(dia)
     where f.alumno_id = p_alumno_id
       and f.anotada_hasta < v_hoy
       and extract(isodow from d.dia)::smallint = any (f.dias_semana)
    on conflict (actividad_fija_id, fecha) do nothing;
  end if;

  update public.actividades_fijas f
     set anotada_hasta = v_hoy
   where f.alumno_id = p_alumno_id and f.anotada_hasta < v_hoy;
end
$$;

revoke all on function public.anotar_actividades_fijas(uuid) from public, anon, authenticated;
grant execute on function public.anotar_actividades_fijas(uuid) to service_role;
