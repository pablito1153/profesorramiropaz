// Ensayo local de la migración de la agenda de antropometrías, sin tocar la base real:
//
//   node supabase/tests/agenda_antropometria.mjs
//
// esquema-produccion.sql no trae las tablas del turnero, así que acá se arma a
// mano el estado de producción previo (columnas, índices, trigger, policy y
// grants tal como estaban el 2026-12-04), se aplica la migración dos veces (la
// segunda no tiene que fallar) y se corre supabase/tests/agenda_antropometria.sql.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const leer = (ruta) => readFileSync(path.join(raiz, ruta), "utf8");
const MIGRACION = "supabase/migrations/20261204120000_agenda_antropometria.sql";

const ESTADO_PREVIO = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;

create table public.antropometria_clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  email text not null,
  telefono text not null,
  dni text,
  created_at timestamptz not null default now()
);
create unique index antropometria_clientes_dni_idx on public.antropometria_clientes (dni);

create table public.turnos_antropometria (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  hora time not null,
  estado text not null default 'disponible' check (estado in ('disponible', 'reservado', 'cancelado')),
  created_at timestamptz not null default now(),
  cliente_id uuid references public.antropometria_clientes(id),
  unique (fecha, hora)
);
alter table public.turnos_antropometria enable row level security;
alter table public.antropometria_clientes enable row level security;
create policy "lectura publica solo disponibles" on public.turnos_antropometria
  for select using (estado = 'disponible');
grant all on public.turnos_antropometria, public.antropometria_clientes to anon, authenticated;

create function public.validar_un_turno_futuro_por_cliente() returns trigger language plpgsql as $f$
begin
  if new.estado = 'reservado' and new.cliente_id is not null and exists (
    select 1 from public.turnos_antropometria t
    where t.cliente_id = new.cliente_id and t.estado = 'reservado' and t.fecha >= current_date and t.id <> new.id
  ) then
    raise exception 'DNI_DUPLICADO';
  end if;
  return new;
end $f$;
create trigger trg_un_turno_futuro_por_cliente before insert or update on public.turnos_antropometria
  for each row execute function public.validar_un_turno_futuro_por_cliente();

create function public.reprogramar_turno(p_turno_actual_id uuid, p_nuevo_turno_id uuid, p_cliente_id uuid)
  returns boolean language sql as $f$ select true $f$;

create table public.turno_accesos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.antropometria_clientes(id) on delete cascade,
  codigo_hash text not null,
  expira_en timestamptz not null,
  sesion_expira_en timestamptz
);
create table public.rate_limits (
  clave text primary key,
  contador int not null default 0,
  ventana_inicio timestamptz not null default now()
);
create function public.limpiar_seguridad_turnos() returns void language sql as $f$
  delete from public.turno_accesos where expira_en < now() - interval '1 day';
  delete from public.rate_limits where ventana_inicio < now() - interval '1 day';
$f$;

create table public.finanzas_ingresos_extra (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  concepto text not null,
  descripcion text,
  cantidad integer,
  monto integer not null,
  fecha date not null,
  created_at timestamptz not null default now()
);
`;

const db = new PGlite();
try {
  await db.exec(ESTADO_PREVIO);
  await db.exec(leer(MIGRACION));
  await db.exec(leer(MIGRACION));
  const resultados = await db.exec(`begin;\n${leer("supabase/tests/agenda_antropometria.sql")}\nrollback;`);
  const ultimo = resultados.filter((r) => r.rows.length > 0).at(-1)?.rows[0];
  console.log(ultimo?.resultado ?? "sin resultado");
  process.exitCode = ultimo?.resultado === "TODAS LAS PRUEBAS PASARON" ? 0 : 1;
} catch (error) {
  console.error(`falló: ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
