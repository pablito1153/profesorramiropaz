# Entrenamiento por Semana/Día Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the calendar-date-based training day model (`fecha`) with a semana/día model (1-5 días por semana, sin fecha fija), completable en cualquier orden y bloqueado definitivamente al terminarse, per `docs/superpowers/specs/2026-07-27-entrenamiento-semana-dia-design.md`.

**Architecture:** New `entrenamiento_dias` table (alumno_id, numero_semana, numero_dia, nombre) replaces `fecha` as the identity of a training day on `rutina_bloques` and `sesiones`. Lock = existence of a `sesiones` row for that `dia_id`, enforced server-side (RPC + RLS). Heatmap/racha keep working off `sesiones.created_at` (the real completion timestamp), converted to Argentina time.

**Tech Stack:** Next.js 16 App Router, Supabase (Postgres + RLS + RPC), TypeScript, no test framework in this repo — verification steps below are manual (dev server + direct SQL checks via Supabase), not automated tests.

## Global Constraints

- All new/changed SQL is applied via `mcp__supabase__apply_migration` (this project's existing convention — no local `.sql` migration files in the repo; see `mcp__supabase__list_migrations`).
- Timezone: any date derived from a `timestamptz` (for heatmap/racha) MUST be converted to `America/Argentina/Buenos_Aires` before extracting a calendar day — both in SQL (`at time zone`) and in TS (`lib/fecha.ts`). Do not use raw UTC dates. This was a real prior bug (commit `47e66e3`).
- The 3 alumnos / 43 `rutina_bloques` / 2 `sesiones` currently in Supabase are confirmed test data — the migration truncates them, no migration script needed.
- Every admin/student mutation that touches `rutina_bloques`, `rutina_ejercicios`, or `sesiones` must go through the existing ownership/lock checks (RPC for rutina, direct check for sesiones) — never trust a client-supplied `alumnoId`/`diaId` pairing without verifying it server-side.
- Max 5 días por semana (`numero_dia between 1 and 5`), enforced by DB check constraint AND by disabling the "+ Agregar día" UI at 5.

---

### Task 1: Database migration — `entrenamiento_dias`, drop `fecha`, rewrite RPC, reset test data

**Files:**
- No repo files — applied via `mcp__supabase__apply_migration` (tool name: `crear_entrenamiento_dias_y_migrar_fecha`).

**Interfaces:**
- Produces: table `entrenamiento_dias(id uuid, alumno_id uuid, numero_semana smallint, numero_dia smallint, nombre text, created_at timestamptz)`; `rutina_bloques.dia_id uuid not null`; `sesiones.dia_id uuid not null unique`; RPC `guardar_rutina_dia(p_alumno_id uuid, p_dia_id uuid, p_bloques jsonb) returns jsonb` (signature changed from `p_fecha date` to `p_dia_id uuid`, now also rejects if the día is already completed).
- Consumes: existing tables `alumnos`, `rutina_bloques`, `rutina_ejercicios`, `sesiones`, `sesion_ejercicios`, `sesion_series`, `ejercicios` (unchanged shape except the columns listed above).

- [ ] **Step 1: Confirm current row counts one more time (safety check before truncating)**

Run via `mcp__supabase__execute_sql`:
```sql
select
  (select count(*) from alumnos) as alumnos,
  (select count(*) from rutina_bloques) as bloques,
  (select count(*) from sesiones) as sesiones;
```
Expected: `alumnos = 3`, `bloques = 43`, `sesiones = 2` (or close — these are the confirmed test-data counts from brainstorming). If any count looks materially larger (e.g. hundreds of sesiones), STOP and re-confirm with the user before truncating — do not proceed on stale assumptions.

- [ ] **Step 2: Apply the migration**

Call `mcp__supabase__apply_migration` with `name: "crear_entrenamiento_dias_y_migrar_fecha"` and this SQL:

```sql
-- 1. Nueva identidad del día: semana + número de día, en vez de fecha.
create table entrenamiento_dias (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references alumnos(id) on delete cascade,
  numero_semana smallint not null check (numero_semana >= 1),
  numero_dia smallint not null check (numero_dia between 1 and 5),
  nombre text,
  created_at timestamptz not null default now(),
  unique (alumno_id, numero_semana, numero_dia)
);
alter table entrenamiento_dias enable row level security;
create policy "alumno lee sus propios dias" on entrenamiento_dias for select using (
  auth.uid() = alumno_id
  and exists (
    select 1 from alumnos a
    where a.id = auth.uid()
      and a.activo = true
      and (a.periodo_inicio is null or (now() at time zone 'America/Argentina/Buenos_Aires')::date >= a.periodo_inicio)
      and (a.periodo_fin is null or (now() at time zone 'America/Argentina/Buenos_Aires')::date <= a.periodo_fin)
  )
);

-- 2. Resetear datos de prueba (confirmado con el usuario: no hay datos reales todavía).
truncate table sesion_series, sesion_ejercicios, sesiones, rutina_ejercicios, rutina_bloques restart identity cascade;

-- 3. rutina_bloques: fecha -> dia_id
alter table rutina_bloques drop column fecha cascade;
alter table rutina_bloques add column dia_id uuid not null references entrenamiento_dias(id) on delete cascade;

drop policy "alumno lee sus propios bloques" on rutina_bloques;
create policy "alumno lee sus propios bloques" on rutina_bloques for select using (
  auth.uid() = alumno_id
  and exists (
    select 1 from alumnos a
    where a.id = auth.uid()
      and a.activo = true
      and (a.periodo_inicio is null or (now() at time zone 'America/Argentina/Buenos_Aires')::date >= a.periodo_inicio)
      and (a.periodo_fin is null or (now() at time zone 'America/Argentina/Buenos_Aires')::date <= a.periodo_fin)
  )
);

-- 4. rutina_ejercicios: se elimina `fecha` sin reemplazo (era una denormalización
--    para filtrar por rango de fechas; ese caso de uso desaparece con el rediseño).
alter table rutina_ejercicios drop column fecha cascade;

drop policy "alumno lee su propia rutina" on rutina_ejercicios;
create policy "alumno lee su propia rutina" on rutina_ejercicios for select using (
  auth.uid() = alumno_id
  and exists (
    select 1 from alumnos a
    where a.id = auth.uid()
      and a.activo = true
      and (a.periodo_inicio is null or (now() at time zone 'America/Argentina/Buenos_Aires')::date >= a.periodo_inicio)
      and (a.periodo_fin is null or (now() at time zone 'America/Argentina/Buenos_Aires')::date <= a.periodo_fin)
  )
);

-- 5. sesiones: fecha -> dia_id. `unique(dia_id)` alcanza (un dia_id ya es de un solo alumno).
alter table sesiones drop column fecha cascade;
alter table sesiones add column dia_id uuid not null unique references entrenamiento_dias(id) on delete cascade;

-- 6. RPC guardar_rutina_dia: p_fecha -> p_dia_id, valida pertenencia Y que el día
--    no esté ya completado (existe sesiones para ese dia_id) antes de tocar nada.
create or replace function public.guardar_rutina_dia(p_alumno_id uuid, p_dia_id uuid, p_bloques jsonb)
 returns jsonb
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_bloque            jsonb;
  v_ejercicio         jsonb;
  v_bloque_id         uuid;
  v_rutina_ejercicio  uuid;
  v_orden_bloque      smallint := 0;
  v_orden_ejercicio   smallint := 0;
  v_bloques_vivos     uuid[] := '{}';
  v_ejercicios_vivos  uuid[] := '{}';
  v_nombre            text;
  v_series            smallint;
  v_repeticiones      text;
  v_observaciones     text;
  v_resultado         jsonb;
begin
  if p_alumno_id is null or p_dia_id is null then
    raise exception 'Faltan alumno o día.';
  end if;
  if jsonb_typeof(p_bloques) <> 'array' then
    raise exception 'El borrador tiene que ser un array de bloques.';
  end if;

  if not exists (select 1 from entrenamiento_dias where id = p_dia_id and alumno_id = p_alumno_id) then
    raise exception 'Ese día no pertenece a este alumno.';
  end if;
  if exists (select 1 from sesiones where dia_id = p_dia_id) then
    raise exception 'Este día ya fue completado y no se puede editar.';
  end if;

  for v_bloque in select value from jsonb_array_elements(p_bloques)
  loop
    v_orden_bloque := v_orden_bloque + 1;
    v_nombre := coalesce(nullif(btrim(v_bloque->>'nombre'), ''), 'Bloque ' || v_orden_bloque);

    if v_bloque->>'id' is null then
      insert into rutina_bloques (alumno_id, dia_id, nombre, orden)
      values (p_alumno_id, p_dia_id, v_nombre, v_orden_bloque)
      returning id into v_bloque_id;
    else
      v_bloque_id := (v_bloque->>'id')::uuid;
      update rutina_bloques
         set nombre = v_nombre,
             orden  = v_orden_bloque
       where id = v_bloque_id
         and alumno_id = p_alumno_id
         and dia_id = p_dia_id;
      if not found then
        raise exception 'El bloque % no pertenece a este alumno en este día.', v_bloque_id;
      end if;
    end if;

    v_bloques_vivos := v_bloques_vivos || v_bloque_id;

    v_orden_ejercicio := 0;
    for v_ejercicio in
      select value from jsonb_array_elements(coalesce(v_bloque->'ejercicios', '[]'::jsonb))
    loop
      v_orden_ejercicio := v_orden_ejercicio + 1;

      v_series       := (v_ejercicio->>'series')::smallint;
      v_repeticiones := v_ejercicio->>'repeticiones';
      v_observaciones := nullif(btrim(coalesce(v_ejercicio->>'observaciones', '')), '');

      if v_series is null or v_series <= 0 or v_repeticiones is null or v_repeticiones !~ '^[0-9]+(-[0-9]+)*$' then
        raise exception 'Series y repeticiones tienen que ser válidas.';
      end if;
      if v_repeticiones like '%-%' and array_length(string_to_array(v_repeticiones, '-'), 1) <> v_series then
        raise exception 'La cantidad de repeticiones por serie tiene que coincidir con las series.';
      end if;
      if v_ejercicio->>'ejercicioId' is null then
        raise exception 'Falta el ejercicio en una de las tarjetas.';
      end if;

      if v_ejercicio->>'id' is null then
        insert into rutina_ejercicios
          (alumno_id, bloque_id, ejercicio_id, series, repeticiones, observaciones, orden)
        values
          (p_alumno_id, v_bloque_id, (v_ejercicio->>'ejercicioId')::uuid,
           v_series, v_repeticiones, v_observaciones, v_orden_ejercicio)
        returning id into v_rutina_ejercicio;
      else
        v_rutina_ejercicio := (v_ejercicio->>'id')::uuid;
        update rutina_ejercicios
           set bloque_id     = v_bloque_id,
               ejercicio_id  = (v_ejercicio->>'ejercicioId')::uuid,
               series        = v_series,
               repeticiones  = v_repeticiones,
               observaciones = v_observaciones,
               orden         = v_orden_ejercicio,
               alumno_id     = p_alumno_id
         where id = v_rutina_ejercicio
           and alumno_id = p_alumno_id
           and bloque_id in (select id from rutina_bloques where dia_id = p_dia_id);
        if not found then
          raise exception 'El ejercicio % no pertenece a este alumno en este día.', v_rutina_ejercicio;
        end if;
      end if;

      v_ejercicios_vivos := v_ejercicios_vivos || v_rutina_ejercicio;
    end loop;
  end loop;

  delete from rutina_ejercicios
   where alumno_id = p_alumno_id
     and bloque_id in (select id from rutina_bloques where dia_id = p_dia_id)
     and not (id = any(v_ejercicios_vivos));

  delete from rutina_bloques
   where alumno_id = p_alumno_id
     and dia_id = p_dia_id
     and not (id = any(v_bloques_vivos));

  select coalesce(jsonb_agg(b order by b.orden), '[]'::jsonb)
    into v_resultado
  from (
    select rb.id,
           rb.nombre,
           rb.orden,
           coalesce((
             select jsonb_agg(
                      jsonb_build_object(
                        'id', re.id,
                        'ejercicioId', re.ejercicio_id,
                        'nombre', e.nombre,
                        'series', re.series,
                        'repeticiones', re.repeticiones,
                        'orden', re.orden,
                        'observaciones', re.observaciones
                      ) order by re.orden
                    )
             from rutina_ejercicios re
             join ejercicios e on e.id = re.ejercicio_id
             where re.bloque_id = rb.id
           ), '[]'::jsonb) as ejercicios
    from rutina_bloques rb
    where rb.alumno_id = p_alumno_id
      and rb.dia_id = p_dia_id
  ) b;

  return v_resultado;
end;
$function$;
```

- [ ] **Step 3: Verify the migration**

Run via `mcp__supabase__execute_sql`:
```sql
select count(*) from rutina_bloques; -- expect 0
select count(*) from sesiones; -- expect 0
select column_name from information_schema.columns where table_name = 'rutina_bloques' and column_name = 'fecha'; -- expect 0 rows
select column_name from information_schema.columns where table_name = 'entrenamiento_dias'; -- expect id, alumno_id, numero_semana, numero_dia, nombre, created_at
```
Expected: bloques/sesiones empty, no `fecha` column left on `rutina_bloques`, `entrenamiento_dias` has the 6 expected columns.

- [ ] **Step 4: No commit needed (DB-only change, nothing to stage in git)**

---

### Task 2: `lib/fecha.ts` — Argentina-date helper for timestamps

**Files:**
- Modify: `lib/fecha.ts`

**Interfaces:**
- Produces: `fechaISODesdeTimestamp(iso: string): string` — converts any ISO timestamp (e.g. `sesiones.created_at`) to a `"YYYY-MM-DD"` Argentina-calendar-day string, for use by `getHistorialEjercicios`, `getUltimosRegistros`, `getCalendarioActividad`, `obtenerSesionesAlumno`, `obtenerHistorialEjerciciosAlumno` (Task 3 and Task 4 consume this).

- [ ] **Step 1: Add the function**

Append to `lib/fecha.ts` (after `fechaISO`):
```ts
/**
 * Igual que `fechaISO(hoyArgentina())` pero para un timestamp cualquiera (ej.
 * `sesiones.created_at`): convierte ese instante a su día calendario en
 * Argentina (GMT-3), no en el huso del servidor. Se usa para el heatmap y la
 * racha, que ahora se calculan sobre cuándo se completó realmente un día
 * (created_at) en vez de una fecha planificada.
 */
export function fechaISODesdeTimestamp(iso: string): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const obtener = (tipo: "year" | "month" | "day") => partes.find((p) => p.type === tipo)?.value;
  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
}
```

- [ ] **Step 2: Manual verification**

Run: `node -e "process.env.TZ='UTC'; const {fechaISODesdeTimestamp}=require('./lib/fecha.ts')"` won't work directly (TS) — instead verify by reasoning: for `iso = "2026-07-27T02:30:00Z"` (02:30 UTC = 23:30 the previous day in Argentina, GMT-3), the function must return the previous day's date, not `2026-07-27`. Confirm this manually once Task 3's `getCalendarioActividad` is wired up (Task 3, Step 3) rather than as an isolated check — there's no test runner in this repo to unit-test it standalone.

- [ ] **Step 3: Commit**

```bash
git add lib/fecha.ts
git commit -m "Sumar fechaISODesdeTimestamp para convertir created_at a dia argentino"
```

---

### Task 3: `lib/rutinas.ts` — student-facing queries rewritten for semana/día

**Files:**
- Modify: `lib/rutinas.ts` (full rewrite of the public API; keep `MediaEjercicio`, `EjercicioPlanificado`, `BloquePlanificado`, `SerieRegistrada`, `EjercicioRegistrado`, `SesionRegistrada`, `SerieHistorial`, `SesionHistorial`, `HistorialEjercicio` types as-is — only the day/week/summary types and the query functions change)

**Interfaces:**
- Consumes: `Alumno` (from `lib/alumnos.ts`), `hoyArgentina`/`fechaISO`/`fechaISODesdeTimestamp` (from `lib/fecha.ts`, Task 2).
- Produces (new/changed, consumed by Task 5's `actions.ts` and Task 6's `EntrenamientoDashboard.tsx`):
  - `type EntrenamientoDia = { id: string; numeroDia: number; nombre: string | null; bloques: BloquePlanificado[]; sesion: SesionRegistrada | null }`
  - `type EntrenamientoSemana = { numeroSemana: number; dias: EntrenamientoDia[] }`
  - `type PlanAlumno = { semanas: EntrenamientoSemana[]; rachaActual: number; sesionesEsteMes: number }`
  - `getPlanAlumno(alumno: Alumno | null): Promise<PlanAlumno>`
  - `getUltimosRegistros(alumnoId: string, ejercicioIds: string[]): Promise<Record<string, UltimoRegistroEjercicio>>` (dropped the `antesDeFecha` param)
  - `type EstadoDiaCalendario = "completado" | "descanso"` (dropped `"incompleto"` — no longer computable without date-scheduled plans)
  - `getCalendarioActividad(alumnoId: string): Promise<CalendarioActividadData>` (now sourced from `sesiones.created_at` only)
  - `getHistorialEjercicios(alumnoId: string): Promise<HistorialEjercicio[]>` (same shape, `fecha` field now derived from `created_at`)
  - REMOVED: `EstadoDia`, `DiaEntrenamiento`, `ResumenEntrenamiento`, `DetalleSemana`, `getResumenEntrenamiento`, `getSemana`, `getDetalleSemana` (superseded by `getPlanAlumno`)

- [ ] **Step 1: Replace the day/week/summary types and remove date-strip helpers**

Delete from `lib/rutinas.ts`: `EstadoDia` (line 6), `DiaEntrenamiento` (lines 8-13), `ResumenEntrenamiento` (lines 15-21), `DetalleSemana` (lines 57-60), `NOMBRES_DIA` (line 62), `parsearFecha` (lines 64-67), `inicioDeSemana` (lines 69-73), `fechasDeLaSemana` (lines 75-82), `estaBloqueado` (lines 84-89), `construirSemana` (lines 91-113), `calcularRacha` (lines 115-130), `resumenDemo` (lines 132-159), `getResumenEntrenamiento` (lines 161-206), `getSemana` (lines 285-314), `getDetalleSemana` (lines 316-432).

Add in their place:
```ts
export type EntrenamientoDia = {
  id: string; // entrenamiento_dias id
  numeroDia: number;
  nombre: string | null;
  bloques: BloquePlanificado[];
  sesion: SesionRegistrada | null;
};

export type EntrenamientoSemana = {
  numeroSemana: number;
  dias: EntrenamientoDia[];
};

export type PlanAlumno = {
  semanas: EntrenamientoSemana[];
  rachaActual: number;
  sesionesEsteMes: number;
};

/** Racha de días completados en fechas reales consecutivas (hacia atrás desde hoy), usando cuándo se completó cada sesión (created_at), no la posición semana/día del plan. Hoy es la excepción: un hueco hoy no corta la racha porque todavía puede entrenar. */
function calcularRacha(hoy: Date, fechasConSesion: Set<string>): number {
  let racha = 0;
  const cursor = new Date(hoy);
  for (let i = 0; i < 365; i++) {
    const esHoy = i === 0;
    const fecha = fechaISO(cursor);
    if (fechasConSesion.has(fecha)) racha++;
    else if (!esHoy) break;
    cursor.setDate(cursor.getDate() - 1);
  }
  return racha;
}

/**
 * Plan completo del alumno: todas sus semanas y días (visibles desde el
 * inicio, sin gating secuencial), con el plan de ejercicios y, si ya lo
 * completó, la sesión registrada de cada uno. Reemplaza a
 * `getResumenEntrenamiento`/`getSemana`/`getDetalleSemana`: ya no hay "la
 * semana de hoy", el alumno navega su plan entero de una.
 */
export async function getPlanAlumno(alumno: Alumno | null): Promise<PlanAlumno> {
  const vacio: PlanAlumno = { semanas: [], rachaActual: 0, sesionesEsteMes: 0 };
  const supabase = alumno ? await createClient() : null;
  if (!alumno || !supabase) return vacio;

  const [{ data: diaRows }, { data: bloqueRows }, { data: sesionRows }] = await Promise.all([
    supabase
      .from("entrenamiento_dias")
      .select("id, numero_semana, numero_dia, nombre")
      .eq("alumno_id", alumno.id)
      .order("numero_semana", { ascending: true })
      .order("numero_dia", { ascending: true }),
    supabase
      .from("rutina_bloques")
      .select(
        "id, dia_id, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, valor)))",
      )
      .eq("alumno_id", alumno.id)
      .order("orden", { ascending: true })
      .order("orden", { referencedTable: "rutina_ejercicios", ascending: true }),
    supabase
      .from("sesiones")
      .select(
        "dia_id, comentario, created_at, sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, rpe, comentario, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
      )
      .eq("alumno_id", alumno.id),
  ]);

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    ejercicio_id: string;
    ejercicios:
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }[]
      | null;
  };

  const bloquesPorDia = new Map<string, BloquePlanificado[]>();
  for (const row of bloqueRows ?? []) {
    const r = row as {
      id: string;
      dia_id: string;
      nombre: string;
      orden: number;
      rutina_ejercicios: EjercicioRow[] | null;
    };
    const ejercicios: EjercicioPlanificado[] = (r.rutina_ejercicios ?? [])
      .map((re) => {
        const ejercicio = Array.isArray(re.ejercicios) ? re.ejercicios[0] : re.ejercicios;
        return {
          id: re.id,
          ejercicioId: re.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          series: re.series,
          repeticiones: re.repeticiones,
          orden: re.orden,
          observaciones: re.observaciones,
          media: (ejercicio?.ejercicio_media ?? []).map((m) => ({
            id: m.id,
            tipo: m.tipo,
            url:
              m.tipo === "imagen"
                ? supabase.storage.from("ejercicio-media").getPublicUrl(m.valor).data.publicUrl
                : m.valor,
          })),
        };
      })
      .sort((a, b) => a.orden - b.orden);

    const lista = bloquesPorDia.get(r.dia_id) ?? [];
    lista.push({ id: r.id, nombre: r.nombre, orden: r.orden, ejercicios });
    bloquesPorDia.set(r.dia_id, lista);
  }

  type SesionRow = {
    dia_id: string;
    comentario: string | null;
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      rutina_ejercicio_id: string | null;
      rpe: number | null;
      comentario: string | null;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const sesionPorDia = new Map<string, SesionRegistrada>();
  const fechasConSesion = new Set<string>();
  const inicioMesISO = (() => {
    const hoy = hoyArgentina();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-01`;
  })();
  let sesionesEsteMes = 0;

  for (const row of (sesionRows ?? []) as SesionRow[]) {
    const fecha = fechaISODesdeTimestamp(row.created_at);
    fechasConSesion.add(fecha);
    if (fecha >= inicioMesISO) sesionesEsteMes++;

    sesionPorDia.set(row.dia_id, {
      fecha,
      comentario: row.comentario,
      ejercicios: (row.sesion_ejercicios ?? []).map((se) => {
        const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
        return {
          rutinaEjercicioId: se.rutina_ejercicio_id,
          ejercicioId: se.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          rpe: se.rpe,
          comentario: se.comentario,
          series: (se.sesion_series ?? [])
            .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
            .sort((a, b) => a.numeroSerie - b.numeroSerie),
        };
      }),
    });
  }

  const semanasPorNumero = new Map<number, EntrenamientoDia[]>();
  for (const row of (diaRows ?? []) as { id: string; numero_semana: number; numero_dia: number; nombre: string | null }[]) {
    const dia: EntrenamientoDia = {
      id: row.id,
      numeroDia: row.numero_dia,
      nombre: row.nombre,
      bloques: bloquesPorDia.get(row.id) ?? [],
      sesion: sesionPorDia.get(row.id) ?? null,
    };
    const lista = semanasPorNumero.get(row.numero_semana) ?? [];
    lista.push(dia);
    semanasPorNumero.set(row.numero_semana, lista);
  }

  const semanas: EntrenamientoSemana[] = [...semanasPorNumero.entries()]
    .sort(([a], [b]) => a - b)
    .map(([numeroSemana, dias]) => ({ numeroSemana, dias: dias.sort((a, b) => a.numeroDia - b.numeroDia) }));

  const rachaActual = calcularRacha(hoyArgentina(), fechasConSesion);

  return { semanas, rachaActual, sesionesEsteMes };
}
```

- [ ] **Step 2: Rewrite `getUltimosRegistros` (drop `antesDeFecha`)**

Replace lines 434-484 (the `UltimoRegistroEjercicio` type + `getUltimosRegistros`) with:
```ts
export type UltimoRegistroEjercicio = { fecha: string; series: SerieHistorial[] };

/**
 * Para cada ejercicio de `ejercicioIds`, el registro más reciente que el
 * alumno cargó (en cualquier semana/día), si existe. Ya no hay "antes de
 * hoy": como un día pendiente nunca tiene sesión propia todavía, no hay
 * ambigüedad que evitar con un corte de fecha.
 */
export async function getUltimosRegistros(
  alumnoId: string,
  ejercicioIds: string[],
): Promise<Record<string, UltimoRegistroEjercicio>> {
  const resultado: Record<string, UltimoRegistroEjercicio> = {};
  if (ejercicioIds.length === 0) return resultado;

  const supabase = await createClient();
  if (!supabase) return resultado;

  const { data } = await supabase
    .from("sesiones")
    .select("created_at, sesion_ejercicios(ejercicio_id, sesion_series(numero_serie, peso, repeticiones))")
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });

  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const idsBuscados = new Set(ejercicioIds);
  for (const row of (data ?? []) as Row[]) {
    for (const se of row.sesion_ejercicios ?? []) {
      if (!idsBuscados.has(se.ejercicio_id) || resultado[se.ejercicio_id]) continue;
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;
      resultado[se.ejercicio_id] = { fecha: fechaISODesdeTimestamp(row.created_at), series };
    }
    if (Object.keys(resultado).length === idsBuscados.size) break;
  }

  return resultado;
}
```

- [ ] **Step 3: Simplify `getCalendarioActividad` to 2 states, sourced from `created_at`**

Replace `EstadoDiaCalendario`/`DiaCalendario`/`CalendarioActividadData`/`getCalendarioActividad` (original lines 208-277) with:
```ts
export type EstadoDiaCalendario = "completado" | "descanso";

export type DiaCalendario = {
  fecha: string; // "YYYY-MM-DD"
  estado: EstadoDiaCalendario;
};

export type CalendarioActividadData = {
  hoyISO: string;
  dias: DiaCalendario[];
};

/**
 * Calendario tipo "heatmap" de los últimos 3 meses calendario completos
 * (contando el actual, hasta su último día aunque todavía no haya llegado).
 * Ya no distingue "incompleto" (había plan, no se hizo): sin fecha
 * planificada por día, esa distinción no existe más — sólo si ese día real
 * el alumno completó algún entrenamiento o no.
 */
export async function getCalendarioActividad(alumnoId: string): Promise<CalendarioActividadData> {
  const hoy = hoyArgentina();
  const hoyISO = fechaISO(hoy);

  const supabase = await createClient();
  if (!supabase) return { hoyISO, dias: [] };

  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1);
  const finDeMesActual = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);

  const { data: sesionRows } = await supabase
    .from("sesiones")
    .select("created_at")
    .eq("alumno_id", alumnoId)
    .gte("created_at", desde.toISOString())
    .lte("created_at", new Date(hoy.getTime() + 24 * 60 * 60 * 1000).toISOString());

  const fechasConSesion = new Set<string>(
    (sesionRows ?? []).map((r: { created_at: string }) => fechaISODesdeTimestamp(r.created_at)),
  );

  const dias: DiaCalendario[] = [];
  const cursor = new Date(desde);
  while (cursor <= finDeMesActual) {
    const fecha = fechaISO(cursor);
    dias.push({ fecha, estado: fechasConSesion.has(fecha) ? "completado" : "descanso" });
    cursor.setDate(cursor.getDate() + 1);
  }
  return { hoyISO, dias };
}
```

- [ ] **Step 4: Update `getHistorialEjercicios` to select `created_at` instead of `fecha`**

In the final function (original lines 500-552), change the `.select(...)` call from `"fecha, sesion_ejercicios(...)"` to `"created_at, sesion_ejercicios(...)"`, change `.order("fecha", { ascending: false })` to `.order("created_at", { ascending: false })`, change the `Row` type's `fecha: string` field to `created_at: string`, and change every `row.fecha` reference to `fechaISODesdeTimestamp(row.created_at)`.

- [ ] **Step 5: Update imports**

At the top of the file, change:
```ts
import { hoyArgentina, fechaISO } from "./fecha";
```
to:
```ts
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp } from "./fecha";
```

- [ ] **Step 6: Manual verification**

Run `npx tsc --noEmit` from the repo root. Expected: no errors in `lib/rutinas.ts` itself (errors in files that still import the removed types/functions are expected at this point — they get fixed in Tasks 5-9).

- [ ] **Step 7: Commit**

```bash
git add lib/rutinas.ts
git commit -m "Reescribir lib/rutinas.ts para el modelo semana/dia (getPlanAlumno reemplaza getResumenEntrenamiento/getSemana/getDetalleSemana)"
```

---

### Task 4: `lib/rutina-admin.ts` — admin queries/mutations rewritten for semana/día

**Files:**
- Modify: `lib/rutina-admin.ts`

**Interfaces:**
- Consumes: `fechaISODesdeTimestamp` (Task 2), RPC `guardar_rutina_dia(p_alumno_id, p_dia_id, p_bloques)` (Task 1).
- Produces (consumed by Task 10's `app/admin/entrenamientos/actions.ts` and Task 11's `page.tsx`):
  - `type DiaAdmin = { id: string; numeroSemana: number; numeroDia: number; nombre: string | null; completado: boolean }`
  - `listarDiasAlumno(alumnoId: string): Promise<DiaAdmin[]>`
  - `crearDia(alumnoId: string, numeroSemana: number, numeroDia: number, nombre: string | null): Promise<{ id: string } | { error: string }>`
  - `renombrarDia(diaId: string, nombre: string | null): Promise<{ ok: true } | { error: string }>`
  - `reabrirDia(diaId: string): Promise<{ ok: true } | { error: string }>`
  - `obtenerRutinaAlumno(alumnoId: string): Promise<Record<string, BloquePlanificado[]>>` (now keyed by `dia_id`, same signature)
  - `guardarRutinaDia(alumnoId: string, diaId: string, bloques: BloqueBorradorPayload[])` (param renamed `fecha` → `diaId`, same shape otherwise)
  - `duplicarRutinaDia(alumnoId: string, diaIdOrigen: string, numerosSemanaDestino: number[]): Promise<{ ok: true } | { error: string }>` (destinos ahora son números de semana, no fechas — cada uno crea un día nuevo en el próximo número de día libre de esa semana)
  - `obtenerSesionesAlumno(alumnoId: string): Promise<Record<string, SesionRegistrada>>` (now keyed by `dia_id`, `fecha` field populated from `created_at`)
  - `obtenerHistorialEjerciciosAlumno` (same `created_at` → `fecha` change as Task 3 Step 4)

- [ ] **Step 1: Add `DiaAdmin` type and the semana/día CRUD functions**

After the `Ejercicio` type (line 29), add:
```ts
export type DiaAdmin = {
  id: string;
  numeroSemana: number;
  numeroDia: number;
  nombre: string | null;
  completado: boolean;
};

const MAX_DIAS_POR_SEMANA = 5;

/** Todos los días del plan de un alumno, con si ya están completados (existe sesión). */
export async function listarDiasAlumno(alumnoId: string): Promise<DiaAdmin[]> {
  if (!supabaseAdmin) return [];

  const [{ data: diaRows }, { data: sesionRows }] = await Promise.all([
    supabaseAdmin
      .from("entrenamiento_dias")
      .select("id, numero_semana, numero_dia, nombre")
      .eq("alumno_id", alumnoId)
      .order("numero_semana", { ascending: true })
      .order("numero_dia", { ascending: true }),
    supabaseAdmin.from("sesiones").select("dia_id").eq("alumno_id", alumnoId),
  ]);

  const diasCompletados = new Set((sesionRows ?? []).map((s: { dia_id: string }) => s.dia_id));

  return (diaRows ?? []).map((d: { id: string; numero_semana: number; numero_dia: number; nombre: string | null }) => ({
    id: d.id,
    numeroSemana: d.numero_semana,
    numeroDia: d.numero_dia,
    nombre: d.nombre,
    completado: diasCompletados.has(d.id),
  }));
}

/**
 * Crea un día nuevo. Si `numeroDia` es null, usa el próximo libre de esa
 * semana (tope `MAX_DIAS_POR_SEMANA`). Se usa tanto para "+ Agregar día"
 * (semana existente) como "+ Agregar semana" (numeroSemana = max + 1,
 * numeroDia = null → sale 1).
 */
export async function crearDia(
  alumnoId: string,
  numeroSemana: number,
  numeroDia: number | null,
  nombre: string | null,
): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  let dia = numeroDia;
  if (dia === null) {
    const { data } = await supabaseAdmin
      .from("entrenamiento_dias")
      .select("numero_dia")
      .eq("alumno_id", alumnoId)
      .eq("numero_semana", numeroSemana)
      .order("numero_dia", { ascending: false })
      .limit(1)
      .maybeSingle();
    dia = (data?.numero_dia ?? 0) + 1;
  }
  if (dia > MAX_DIAS_POR_SEMANA) return { error: `Esta semana ya tiene el máximo de ${MAX_DIAS_POR_SEMANA} días.` };

  const { data, error } = await supabaseAdmin
    .from("entrenamiento_dias")
    .insert({ alumno_id: alumnoId, numero_semana: numeroSemana, numero_dia: dia, nombre })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo crear el día." };

  return { id: data.id };
}

/** Próximo número de semana para "+ Agregar semana" (1 si el alumno no tiene ninguna todavía). */
export async function obtenerProximaSemana(alumnoId: string): Promise<number> {
  if (!supabaseAdmin) return 1;
  const { data } = await supabaseAdmin
    .from("entrenamiento_dias")
    .select("numero_semana")
    .eq("alumno_id", alumnoId)
    .order("numero_semana", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.numero_semana ?? 0) + 1;
}

export async function renombrarDia(diaId: string, nombre: string | null): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { error } = await supabaseAdmin.from("entrenamiento_dias").update({ nombre }).eq("id", diaId);
  if (error) return { error: "No se pudo renombrar el día." };
  return { ok: true };
}

/** Borra la sesión del día (irreversible): lo que el alumno cargó se pierde y el día vuelve a estar disponible para completarse de nuevo. */
export async function reabrirDia(diaId: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { error } = await supabaseAdmin.from("sesiones").delete().eq("dia_id", diaId);
  if (error) return { error: "No se pudo reabrir el día." };
  return { ok: true };
}
```

- [ ] **Step 2: Update `obtenerRutinaAlumno` to key by `dia_id`**

Replace the body (original lines 232-285): change `.select("id, fecha, nombre, ...")` to `.select("id, dia_id, nombre, ...")`, drop `.order("fecha", { ascending: true })` (order by `numero_semana`/`numero_dia` now happens via the join — since this function returns a flat `Record<diaId, BloquePlanificado[]>` with no ordering guarantee needed, just drop that `.order` clause entirely and keep the two `orden` orderings), rename the row type's `fecha: string` to `dia_id: string`, and change `(porFecha[r.fecha] ??= [])` to `(porDia[r.dia_id] ??= [])` (also rename the `porFecha` local to `porDia` and the function's return variable name for clarity).

- [ ] **Step 3: Rewrite `guardarRutinaDia`**

Replace lines 376-427: rename the `fecha: string` parameter to `diaId: string`, change the RPC call from `p_fecha: fecha` to `p_dia_id: diaId`, update the JSDoc comment to describe día instead of fecha. Everything else (the diff-based save mechanics, the `BloqueRpc` mapping) stays identical.

- [ ] **Step 4: Rewrite `duplicarRutinaDia` to target semana numbers, always creating new días**

Replace lines 429-468:
```ts
/**
 * Duplica la rutina ya guardada de un día del alumno a otras semanas,
 * creando SIEMPRE un día nuevo (nunca sobreescribe uno existente, completado
 * o no) en el próximo número de día libre de cada semana destino. Reusa
 * `guardarRutinaDia` (mismo RPC por diferencia) con `id: null` en todo el
 * payload, sobre el día recién creado.
 */
export async function duplicarRutinaDia(
  alumnoId: string,
  diaIdOrigen: string,
  numerosSemanaDestino: number[],
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (numerosSemanaDestino.length === 0) return { error: "Elegí al menos una semana." };

  const rutina = await obtenerRutinaAlumno(alumnoId);
  const bloquesOrigen = rutina[diaIdOrigen] ?? [];
  if (bloquesOrigen.length === 0) return { error: "Ese día no tiene ninguna rutina cargada para duplicar." };

  const payload: BloqueBorradorPayload[] = bloquesOrigen.map((b) => ({
    id: null,
    nombre: b.nombre,
    ejercicios: b.ejercicios.map((e) => ({
      id: null,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
    })),
  }));

  for (const numeroSemana of numerosSemanaDestino) {
    const nuevoDia = await crearDia(alumnoId, numeroSemana, null, null);
    if ("error" in nuevoDia) return { error: `No se pudo duplicar a la semana ${numeroSemana}: ${nuevoDia.error}` };

    const resultado = await guardarRutinaDia(alumnoId, nuevoDia.id, payload);
    if ("error" in resultado) return { error: `No se pudo duplicar a la semana ${numeroSemana}: ${resultado.error}` };
  }

  return { ok: true };
}
```

- [ ] **Step 5: Update `obtenerSesionesAlumno` and `obtenerHistorialEjerciciosAlumno`**

In `obtenerSesionesAlumno` (lines 295-345): change `.select("fecha, comentario, ...")` to `.select("dia_id, comentario, created_at, ...")`, drop `.order("fecha", ...)`, rename `porFecha` to `porDia` keyed by `row.dia_id`, and set `fecha: fechaISODesdeTimestamp(row.created_at)` in the returned `SesionRegistrada` (import `fechaISODesdeTimestamp` from `./fecha` at the top of the file, alongside the existing `hoyArgentina, fechaISO` import).

In `obtenerHistorialEjerciciosAlumno` (lines 475-524): apply the identical `created_at` → `fecha` change as Task 3 Step 4 (same shape as `getHistorialEjercicios`).

- [ ] **Step 6: Manual verification**

Run `npx tsc --noEmit`. Expected: no errors in `lib/rutina-admin.ts`.

- [ ] **Step 7: Commit**

```bash
git add lib/rutina-admin.ts
git commit -m "Reescribir lib/rutina-admin.ts para dia_id: crearDia/renombrarDia/reabrirDia y duplicar por semana"
```

---

### Task 5: `app/entrenamientos/actions.ts` — student save action locked, week-nav action removed

**Files:**
- Modify: `app/entrenamientos/actions.ts`

**Interfaces:**
- Consumes: nothing new (still `getAlumnoActual`, `createClient`).
- Produces: `guardarSesionAction` now takes `diaId` (hidden form field) instead of `fecha`, rejects if the día is already completed. `obtenerSemanaAction` removed (all semanas are now server-rendered upfront, no client-side week navigation needed — see Task 6).

- [ ] **Step 1: Rewrite `guardarSesionAction`**

Replace lines 1-192. Remove the `import { getDetalleSemana, getSemana } from "@/lib/rutinas";` import (no longer used in this file) and the `import { hoyArgentina, fechaISO } from "@/lib/fecha";` import (the "solo hoy" check is gone). Change:
```ts
export async function guardarSesionAction(
  _state: GuardarSesionState,
  formData: FormData,
): Promise<GuardarSesionState> {
  const fecha = String(formData.get("fecha") ?? "");
  if (!fecha) {
    return { ok: false, error: "Falta la fecha del entrenamiento." };
  }
  if (fecha !== fechaISO(hoyArgentina())) {
    return { ok: false, error: "Solo podés cargar el entrenamiento del día de hoy." };
  }
```
to:
```ts
export async function guardarSesionAction(
  _state: GuardarSesionState,
  formData: FormData,
): Promise<GuardarSesionState> {
  const diaId = String(formData.get("diaId") ?? "");
  if (!diaId) {
    return { ok: false, error: "Falta el día de entrenamiento." };
  }
```

Then, after the existing `faltaCompletar` check and the `user` auth check (keep both as-is), replace the upsert block:
```ts
  const { data: sesion, error: errorSesion } = await supabase
    .from("sesiones")
    .upsert({ alumno_id: user.id, fecha, comentario: comentarioSesion }, { onConflict: "alumno_id,fecha" })
    .select("id")
    .single();
  if (errorSesion || !sesion) {
    return { ok: false, error: "No se pudo guardar el entrenamiento." };
  }

  // Reemplaza lo cargado antes para este día (permite editar/corregir).
  // sesion_series se borra en cascada al borrar sesion_ejercicios.
  await supabase.from("sesion_ejercicios").delete().eq("sesion_id", sesion.id);
```
with:
```ts
  // Ownership: el día tiene que existir y pertenecer a este alumno. RLS ya lo
  // filtra (política "alumno lee sus propios dias"), así que un `maybeSingle`
  // que no encuentra nada es o bien un día ajeno, o un día fuera del período
  // de acceso vigente — mismo mensaje para no filtrar cuál de los dos es.
  const { data: dia } = await supabase.from("entrenamiento_dias").select("id").eq("id", diaId).maybeSingle();
  if (!dia) {
    return { ok: false, error: "Ese día no está disponible." };
  }

  // A diferencia del modelo viejo, un día ya completado no se puede volver a
  // guardar: es un insert, no un upsert. La unique constraint en
  // sesiones.dia_id es la última línea de defensa si dos pestañas mandan el
  // mismo día a la vez.
  const { data: sesion, error: errorSesion } = await supabase
    .from("sesiones")
    .insert({ alumno_id: user.id, dia_id: diaId, comentario: comentarioSesion })
    .select("id")
    .single();
  if (errorSesion) {
    if (errorSesion.code === "23505") {
      return { ok: false, error: "Este día ya fue completado." };
    }
    return { ok: false, error: "No se pudo guardar el entrenamiento." };
  }
```

- [ ] **Step 2: Remove `obtenerSemanaAction`**

Delete lines 194-206 (the whole function) — no longer needed since Task 6 renders every semana/día server-side upfront.

- [ ] **Step 3: Manual verification**

Run `npx tsc --noEmit`. Expected: errors remaining only in files not yet updated (`EntrenamientoDashboard.tsx`, `RegistrarEntrenamiento.tsx` — Task 6/7).

- [ ] **Step 4: Commit**

```bash
git add app/entrenamientos/actions.ts
git commit -m "Bloquear guardarSesionAction tras completar un dia y sacar obtenerSemanaAction"
```

---

### Task 6: `app/entrenamientos/page.tsx` + `EntrenamientoDashboard.tsx` — weeks/days list UI

**Files:**
- Modify: `app/entrenamientos/page.tsx`
- Modify: `app/entrenamientos/EntrenamientoDashboard.tsx` (near-full rewrite)

**Interfaces:**
- Consumes: `getPlanAlumno`, `getUltimosRegistros` (Task 3); `EntrenamientoSemana`, `EntrenamientoDia` (Task 3).
- Produces: `EntrenamientoDashboard({ plan: PlanAlumno, ultimosRegistros, periodoInicio, periodoFin })` — no more `resumen`/`planPorFecha`/`sesionesPorFecha` props.

- [ ] **Step 1: Update `page.tsx`**

Replace:
```ts
import { getDetalleSemana, getResumenEntrenamiento, getUltimosRegistros } from "@/lib/rutinas";
```
with:
```ts
import { getPlanAlumno, getUltimosRegistros } from "@/lib/rutinas";
```

Replace:
```ts
  const resumen = await getResumenEntrenamiento(alumno);
  const { planPorFecha, sesionesPorFecha } = alumno
    ? await getDetalleSemana(
        alumno.id,
        resumen.semana.map((d) => d.fecha),
      )
    : { planPorFecha: {}, sesionesPorFecha: {} };

  const ejerciciosHoy = (planPorFecha[resumen.hoyISO] ?? []).flatMap((b) => b.ejercicios.map((e) => e.ejercicioId));
  const ultimosRegistros = alumno
    ? await getUltimosRegistros(alumno.id, ejerciciosHoy, resumen.hoyISO)
    : {};
```
with:
```ts
  const plan = await getPlanAlumno(alumno);
  const ejerciciosDelPlan = plan.semanas.flatMap((s) =>
    s.dias.flatMap((d) => d.bloques.flatMap((b) => b.ejercicios.map((e) => e.ejercicioId))),
  );
  const ultimosRegistros = alumno ? await getUltimosRegistros(alumno.id, ejerciciosDelPlan) : {};
```
(fetching "última carga" for every exercise in the whole plan, not just today's — there's no single "today's exercises" set anymore since any pending día can be opened.)

Replace the `<EntrenamientoDashboard ... />` call:
```tsx
      <EntrenamientoDashboard
        resumen={resumen}
        planPorFecha={planPorFecha}
        sesionesPorFecha={sesionesPorFecha}
        ultimosRegistros={ultimosRegistros}
        periodoInicio={alumno?.periodoInicio ?? null}
        periodoFin={alumno?.periodoFin ?? null}
      />
```
with:
```tsx
      <EntrenamientoDashboard
        plan={plan}
        ultimosRegistros={ultimosRegistros}
        periodoInicio={alumno?.periodoInicio ?? null}
        periodoFin={alumno?.periodoFin ?? null}
      />
```

- [ ] **Step 2: Rewrite `EntrenamientoDashboard.tsx`**

Replace the entire file with:
```tsx
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, Dumbbell, Flame, History, Lock } from "lucide-react";
import type { EntrenamientoDia, PlanAlumno, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { PlanSoloLectura } from "./PlanSoloLectura";
import { RegistrarEntrenamiento } from "./RegistrarEntrenamiento";

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function fechaCorta(fecha: string): string {
  return parsearFecha(fecha).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

const DIAS_AVISO_VENCIMIENTO = 7;

function diasHasta(fecha: string, hoyISO: string): number {
  const MS_POR_DIA = 1000 * 60 * 60 * 24;
  return Math.round((parsearFecha(fecha).getTime() - parsearFecha(hoyISO).getTime()) / MS_POR_DIA);
}

export function EntrenamientoDashboard({
  plan,
  ultimosRegistros,
  periodoInicio,
  periodoFin,
}: {
  plan: PlanAlumno;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  periodoInicio: string | null;
  periodoFin: string | null;
}) {
  const { semanas, rachaActual, sesionesEsteMes } = plan;

  const primerPendiente = useMemo(() => {
    for (const semana of semanas) {
      const dia = semana.dias.find((d) => !d.sesion);
      if (dia) return dia.id;
    }
    return semanas[0]?.dias[0]?.id ?? null;
  }, [semanas]);

  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(primerPendiente);
  const [semanaAbierta, setSemanaAbierta] = useState<number | null>(semanas[0]?.numeroSemana ?? null);

  const diaSeleccionado: EntrenamientoDia | null =
    semanas.flatMap((s) => s.dias).find((d) => d.id === diaSeleccionadoId) ?? null;
  const tienePlanContenido = (diaSeleccionado?.bloques ?? []).some((b) => b.ejercicios.length > 0);

  const hoyISO = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);
  const diasParaVencer = periodoFin ? diasHasta(periodoFin, hoyISO) : null;
  const porVencer = diasParaVencer !== null && diasParaVencer >= 0 && diasParaVencer <= DIAS_AVISO_VENCIMIENTO;
  const cuentaVencida = diasParaVencer !== null && diasParaVencer < 0;

  return (
    <div className="flex flex-col gap-6">
      {porVencer && periodoFin && (
        <div className="flex items-center gap-3 rounded-lg bg-amber-500/10 p-4 text-sm text-amber-500">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>
            {diasParaVencer === 0
              ? "Tu período de entrenamiento vence hoy."
              : `Tu período de entrenamiento vence en ${diasParaVencer} día${diasParaVencer === 1 ? "" : "s"} (${fechaCorta(periodoFin)}).`}{" "}
            Hablá con el profe para renovarlo.
          </span>
        </div>
      )}

      {cuentaVencida ? (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Lock className="h-4 w-4" />
          </span>
          <p className="text-sm text-body">
            Tu período de entrenamiento terminó. Hablá con el profe para renovarlo.
            {periodoInicio && periodoFin && (
              <span className="block text-xs text-muted">
                Período habilitado: {fechaCorta(periodoInicio)} al {fechaCorta(periodoFin)}.
              </span>
            )}
          </p>
        </div>
      ) : (
        <>
          <section className="flex items-center justify-center gap-6 rounded-lg border border-surface-high bg-transparent p-5">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-blue-light" />
              <div>
                <p className="font-bold text-ink">{rachaActual} seguidos</p>
                <p className="text-xs text-muted">Racha actual</p>
              </div>
            </div>
            <span className="h-8 w-px bg-surface-high" />
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-blue-light" />
              <div>
                <p className="font-bold text-ink">{sesionesEsteMes}</p>
                <p className="text-xs text-muted">Este mes</p>
              </div>
            </div>
          </section>

          {semanas.length === 0 ? (
            <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
              Todavía no hay ningún plan cargado. Hablá con el profe.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {semanas.map((semana) => {
                const abierta = semanaAbierta === semana.numeroSemana;
                return (
                  <div key={semana.numeroSemana} className="flex flex-col gap-2 rounded-lg bg-surface p-3">
                    <button
                      type="button"
                      onClick={() => setSemanaAbierta(abierta ? null : semana.numeroSemana)}
                      className="flex items-center justify-between gap-2 px-1 py-1 text-left"
                    >
                      <span className="text-sm font-bold uppercase tracking-wide text-ink">
                        Semana {semana.numeroSemana}
                      </span>
                      <ChevronDown className={`h-4 w-4 text-muted transition-transform ${abierta ? "rotate-180" : ""}`} />
                    </button>

                    {abierta && (
                      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                        {semana.dias.map((dia) => {
                          const completado = Boolean(dia.sesion);
                          const seleccionado = dia.id === diaSeleccionadoId;
                          return (
                            <button
                              key={dia.id}
                              type="button"
                              onClick={() => setDiaSeleccionadoId(dia.id)}
                              aria-pressed={seleccionado}
                              className={`hover-select flex flex-col items-center gap-0.5 rounded-md p-2 text-center transition-colors ${
                                completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"
                              } ${seleccionado ? "ring-2 ring-inset ring-blue-light" : ""}`}
                            >
                              <span className="text-sm font-extrabold">Día {dia.numeroDia}</span>
                              {dia.nombre && <span className="truncate text-[0.65rem] opacity-80">{dia.nombre}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {diaSeleccionado &&
            (!tienePlanContenido ? (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
                  <Dumbbell className="h-4 w-4" />
                </span>
                <p className="text-sm text-body">El profe todavía no cargó los ejercicios de este día.</p>
              </div>
            ) : diaSeleccionado.sesion ? (
              <PlanSoloLectura
                key={diaSeleccionado.id}
                plan={diaSeleccionado.bloques}
                sesion={diaSeleccionado.sesion}
              />
            ) : (
              <RegistrarEntrenamiento
                key={diaSeleccionado.id}
                diaId={diaSeleccionado.id}
                plan={diaSeleccionado.bloques}
                ultimosRegistros={ultimosRegistros}
              />
            ))}
        </>
      )}

      <Link
        href="/entrenamientos/historial"
        className="flex items-center justify-between gap-3 rounded-lg bg-surface p-4 text-sm text-body transition-colors hover:text-blue-light"
      >
        <span className="flex items-center gap-2">
          <History className="h-4 w-4" />
          Historial completo
        </span>
      </Link>
    </div>
  );
}
```

Note: this drops the "racha celebrando" pulse animation and the beforeunload-style week pagination from the old component — those depended on the "semana de hoy siempre visible + revalidation of the same window" pattern that no longer applies once everything is server-rendered upfront. If the user wants the racha-pulse celebration back, that is a small independent follow-up (framer-motion `animate` on the racha number keyed off a "just increased" ref, same technique as the removed code) — flag it in the task's completion notes rather than silently dropping it without mention.

- [ ] **Step 3: Manual verification**

Run `npx tsc --noEmit`. Then start the dev server (`npm run dev`), log in as a test alumno (after Task 12 creates at least one día via the admin panel — this step may need to happen after Task 12 in practice; note the cross-dependency), and confirm: the week list renders, selecting a pending día shows `RegistrarEntrenamiento`, completing it shows `PlanSoloLectura` afterward and blocks re-submission.

- [ ] **Step 4: Commit**

```bash
git add app/entrenamientos/page.tsx app/entrenamientos/EntrenamientoDashboard.tsx
git commit -m "Reemplazar la tira semanal por fecha con lista de semanas/dias del plan"
```

---

### Task 7: `RegistrarEntrenamiento.tsx` — `diaId` instead of `fecha`, no re-edit path

**Files:**
- Modify: `app/entrenamientos/RegistrarEntrenamiento.tsx`

**Interfaces:**
- Consumes: `guardarSesionAction` (Task 5).
- Produces: `RegistrarEntrenamiento({ diaId, plan, ultimosRegistros })` — drops the `fecha` and `sesion` props (a día rendered by this component is always pending, so there is never a previous `sesion` to prefill from or a fecha to display).

- [ ] **Step 1: Update the props and hidden field**

Change the function signature (lines 36-46):
```tsx
export function RegistrarEntrenamiento({
  fecha,
  plan,
  sesion,
  ultimosRegistros,
}: {
  fecha: string;
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
}) {
```
to:
```tsx
export function RegistrarEntrenamiento({
  diaId,
  plan,
  ultimosRegistros,
}: {
  diaId: string;
  plan: BloquePlanificado[];
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
}) {
```

Remove the now-unused `SesionRegistrada` from the type import on line 17 (keep `BloquePlanificado, MediaEjercicio, UltimoRegistroEjercicio`).

- [ ] **Step 2: Drop the `sesion?.ejercicios.find(...)` prefill lookups**

In the three `useState` initializers that reference `sesion` (`comentariosAbiertos` init around line 56-65, `valores` init around line 75-90, `detalleEjercicio` init around line 92-103): remove the `const previa = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);` lines and every reference to `previa` (a pending día never has a prior sesión, so these always resolved to `undefined` in practice once this component only renders for pending días — simplify to the "no previous value" branch directly, e.g. `iniciales[ej.id] = { rpe: 5, comentario: "" };` and `peso: "", repeticiones: String(repeticionesDeLaSerie(ej.repeticiones, numeroSerie))`).

Also remove `const [comentarioSesion, setComentarioSesion] = useState(sesion?.comentario ?? "");` → `useState("")`.

- [ ] **Step 3: Update the hidden field and button label**

Change:
```tsx
      <input type="hidden" name="fecha" value={fecha} />
```
to:
```tsx
      <input type="hidden" name="diaId" value={diaId} />
```

Change the submit button (lines 401-408) — drop the `sesion ? "Actualizar entrenamiento" : "Terminar entrenamiento"` ternary (there is no more "update" path):
```tsx
      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-emerald-600 py-3 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-emerald enabled:hover:-translate-y-0.5"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dumbbell className="h-4 w-4" />}
        Terminar entrenamiento
      </button>
```

And the toast description (around line 415): drop the `sesion ? "Actualizamos tus datos de hoy." : ...` ternary, always show `"Sumaste un entrenamiento más a tu racha."`.

- [ ] **Step 4: Update "última vez" label**

The `fechaCorta(ultimoRegistro.fecha)` reference (around line 258) stays as-is — `ultimoRegistro.fecha` still exists on `UltimoRegistroEjercicio` (Task 3), just now derived from `created_at` instead of the old `fecha` column. No change needed here.

- [ ] **Step 5: Manual verification**

Run `npx tsc --noEmit`. Expected: no errors in this file.

- [ ] **Step 6: Commit**

```bash
git add app/entrenamientos/RegistrarEntrenamiento.tsx
git commit -m "Adaptar RegistrarEntrenamiento a diaId: sin prefill de sesion previa ni boton Actualizar"
```

---

### Task 8: `PlanSoloLectura.tsx` — becomes the "completed day" viewer

**Files:**
- Modify: `app/entrenamientos/PlanSoloLectura.tsx`

**Interfaces:**
- Produces: `PlanSoloLectura({ plan, sesion })` — `sesion` is now required (this component is only ever rendered for a completed día, per Task 6), and `esFuturo` is dropped entirely (no such concept anymore — a día is either pending, shown via `RegistrarEntrenamiento`, or completed, shown here).

- [ ] **Step 1: Update props and drop the `esFuturo` branching**

Change the signature (lines 19-27):
```tsx
export function PlanSoloLectura({
  plan,
  sesion,
  esFuturo,
}: {
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  esFuturo: boolean;
}) {
```
to:
```tsx
export function PlanSoloLectura({
  plan,
  sesion,
}: {
  plan: BloquePlanificado[];
  sesion: SesionRegistrada;
}) {
```

- [ ] **Step 2: Update the header line and drop the `!esFuturo &&` guard**

Replace:
```tsx
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Eye className="h-3.5 w-3.5" />
        {esFuturo ? "Vista previa, todavía no llegó este día" : "Solo lectura, ya pasó este día"}
      </p>
```
with:
```tsx
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Eye className="h-3.5 w-3.5" />
        Completado, solo lectura
      </p>
```

Replace:
```tsx
                    {!esFuturo &&
                      (previa ? (
```
with:
```tsx
                    {previa ? (
```
and remove the now-dangling extra `)}` from the old ternary's outer wrapper (the block becomes a plain `previa ? (...) : (...)` without the leading `!esFuturo &&`).

- [ ] **Step 3: Manual verification**

Run `npx tsc --noEmit`.

- [ ] **Step 4: Commit**

```bash
git add app/entrenamientos/PlanSoloLectura.tsx
git commit -m "PlanSoloLectura pasa a ser la vista de dia completado, sin el concepto de esFuturo"
```

---

### Task 9: Historial — 2-state calendar

**Files:**
- Modify: `app/entrenamientos/historial/CalendarioActividad.tsx`

**Interfaces:**
- Consumes: `EstadoDiaCalendario` (now `"completado" | "descanso"`, Task 3).

- [ ] **Step 1: Drop the `"incompleto"` entries**

Change:
```ts
const CLASE_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "bg-emerald-500",
  incompleto: "bg-danger",
  descanso: "bg-surface-high",
};

const ETIQUETA_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "Entrenaste",
  incompleto: "No completado",
  descanso: "Descanso",
};
```
to:
```ts
const CLASE_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "bg-emerald-500",
  descanso: "bg-surface-high",
};

const ETIQUETA_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "Entrenaste",
  descanso: "Descanso",
};
```

- [ ] **Step 2: Drop the "No completado" legend entry**

Remove this block from the legend (around lines 126-129):
```tsx
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-danger" />
          No completado
        </span>
```

- [ ] **Step 3: Manual verification**

Run `npx tsc --noEmit`, then visually check `/entrenamientos/historial` in the dev server — heatmap should render with only green (entrenaste) and grey (descanso) cells, no red.

- [ ] **Step 4: Commit**

```bash
git add app/entrenamientos/historial/CalendarioActividad.tsx
git commit -m "Simplificar el heatmap a 2 estados: ya no hay dia planificado sin sesion"
```

---

### Task 10: Admin server actions — `dia_id`-based mutations, `crearDia`/`renombrarDia`/`reabrirDia`

**Files:**
- Modify: `app/admin/entrenamientos/actions.ts`

**Interfaces:**
- Consumes: `crearDia`, `renombrarDia`, `reabrirDia`, `obtenerProximaSemana`, `listarDiasAlumno`, `guardarRutinaDia`, `duplicarRutinaDia` (Task 4).
- Produces: `guardarRutinaDiaAction` (param renamed `fecha` → `diaId`), `duplicarRutinaDiaAction` (destinos: `number[]` semana numbers), `crearDiaAction`, `renombrarDiaAction`, `reabrirDiaAction`, `listarDiasAlumnoAction`, `obtenerProximaSemanaAction`.

- [ ] **Step 1: Update imports**

Change:
```ts
import {
  duplicarRutinaDia,
  guardarRutinaDia,
  listarAlumnos,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  obtenerRutinaAlumno,
  type BloqueBorradorPayload,
} from "@/lib/rutina-admin";
```
to:
```ts
import {
  crearDia,
  duplicarRutinaDia,
  guardarRutinaDia,
  listarAlumnos,
  listarDiasAlumno,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  obtenerProximaSemana,
  obtenerRutinaAlumno,
  reabrirDia,
  renombrarDia,
  type BloqueBorradorPayload,
} from "@/lib/rutina-admin";
```

- [ ] **Step 2: Rewrite `guardarRutinaDiaAction`**

Replace lines 121-144: change `const fecha = String(formData.get("fecha") ?? "");` + its `/^\d{4}-\d{2}-\d{2}$/` validation to `const diaId = String(formData.get("diaId") ?? "");` + `if (!alumnoId || !diaId) return { ok: false, error: "Faltan datos." };`, and change the call from `guardarRutinaDia(alumnoId, fecha, bloques)` to `guardarRutinaDia(alumnoId, diaId, bloques)`.

- [ ] **Step 3: Rewrite `duplicarRutinaDiaAction`**

Replace lines 146-169:
```ts
export type DuplicarRutinaDiaState = { ok: true } | { ok: false; error: string } | undefined;

/**
 * Copia la rutina ya guardada de un día a otras semanas del mismo alumno,
 * creando un día nuevo en cada una (ver duplicarRutinaDia en
 * lib/rutina-admin.ts). El día de origen siempre se lee de la base, nunca
 * del borrador sin guardar del cliente.
 */
export async function duplicarRutinaDiaAction(
  alumnoId: string,
  diaIdOrigen: string,
  numerosSemanaDestino: number[],
): Promise<DuplicarRutinaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !diaIdOrigen) return { ok: false, error: "Faltan datos." };
  if (numerosSemanaDestino.some((n) => !Number.isInteger(n) || n < 1)) {
    return { ok: false, error: "Semana inválida." };
  }

  const resultado = await duplicarRutinaDia(alumnoId, diaIdOrigen, numerosSemanaDestino);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);

  return { ok: true };
}
```

- [ ] **Step 4: Add `crearDiaAction`, `renombrarDiaAction`, `reabrirDiaAction`, `listarDiasAlumnoAction`, `obtenerProximaSemanaAction`**

Append after `duplicarRutinaDiaAction`:
```ts
export async function listarDiasAlumnoAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  return listarDiasAlumno(alumnoId);
}

export async function obtenerProximaSemanaAction(alumnoId: string) {
  if (!(await getAdminActual())) return 1;
  return obtenerProximaSemana(alumnoId);
}

export type CrearDiaState = { ok: true; id: string } | { ok: false; error: string } | undefined;

export async function crearDiaAction(
  alumnoId: string,
  numeroSemana: number,
  numeroDia: number | null,
): Promise<CrearDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !Number.isInteger(numeroSemana) || numeroSemana < 1) {
    return { ok: false, error: "Datos inválidos." };
  }

  const resultado = await crearDia(alumnoId, numeroSemana, numeroDia, null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, id: resultado.id };
}

export async function renombrarDiaAction(alumnoId: string, diaId: string, nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await renombrarDia(diaId, nombre.trim() || null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export async function reabrirDiaAction(alumnoId: string, diaId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await reabrirDia(diaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}
```

Note: `AccionState` isn't yet defined in this file — check before adding: it is not present in `app/admin/entrenamientos/actions.ts` today (only in the other two admin action files). Define it once, right before `renombrarDiaAction`:
```ts
export type AccionState = { ok: true } | { ok: false; error: string } | undefined;
```

- [ ] **Step 5: Manual verification**

Run `npx tsc --noEmit`. Expected: no errors in this file (downstream `.tsx` consumers still reference the old shape until Tasks 11-13).

- [ ] **Step 6: Commit**

```bash
git add app/admin/entrenamientos/actions.ts
git commit -m "Server actions admin para dia_id: crear/renombrar/reabrir dia y duplicar por semana"
```

---

### Task 11: `app/admin/entrenamientos/alumnos/[id]/page.tsx` — fetch días list instead of rutina-by-fecha

**Files:**
- Modify: `app/admin/entrenamientos/alumnos/[id]/page.tsx`

**Interfaces:**
- Consumes: `listarDiasAlumno` (Task 4).
- Produces: passes a new `dias: DiaAdmin[]` prop to `AlumnoDetalle` (Task 12).

- [ ] **Step 1: Add the import and fetch**

Change:
```ts
import {
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  obtenerAlumnoPorId,
  obtenerHistorialEjerciciosAlumno,
  obtenerRutinaAlumno,
  obtenerSesionesAlumno,
} from "@/lib/rutina-admin";
```
to:
```ts
import {
  listarDiasAlumno,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  obtenerAlumnoPorId,
  obtenerHistorialEjerciciosAlumno,
  obtenerRutinaAlumno,
  obtenerSesionesAlumno,
} from "@/lib/rutina-admin";
```

Add `listarDiasAlumno(id)` to the `Promise.all` array (alongside `obtenerRutinaAlumno(id)` etc.) and destructure it as `dias`, then pass `dias={dias}` to `<AlumnoDetalle ... />`.

- [ ] **Step 2: Manual verification**

Run `npx tsc --noEmit` (expected: error in `AlumnoDetalle.tsx` about the unrecognized `dias` prop, until Task 12).

- [ ] **Step 3: Commit**

```bash
git add "app/admin/entrenamientos/alumnos/[id]/page.tsx"
git commit -m "Cargar la lista de dias del alumno en la pagina de detalle admin"
```

---

### Task 12: `AlumnoDetalle.tsx` — new `SelectorSemanaDia` replacing `SelectorSemana`

**Files:**
- Modify: `app/admin/entrenamientos/alumnos/[id]/AlumnoDetalle.tsx`

**Interfaces:**
- Consumes: `DiaAdmin` type (Task 4), `crearDiaAction`, `renombrarDiaAction`, `reabrirDiaAction`, `obtenerProximaSemanaAction`, `listarDiasAlumnoAction` (Task 10).
- Produces: `AlumnoDetalle` now takes `dias: DiaAdmin[]` instead of deriving day state from `rutina`'s fecha keys; passes `diaId` (instead of `fecha`) to `ConstructorRutina`/`ControlDia`.

- [ ] **Step 1: Update imports and props**

Add to the action imports (from `"../actions"`):
```ts
  crearDiaAction,
  listarDiasAlumnoAction,
  obtenerProximaSemanaAction,
  reabrirDiaAction,
  renombrarDiaAction,
```
Add `import type { DiaAdmin } from "@/lib/rutina-admin";` (alongside the existing `AlumnoResumen, EstadoPeriodo` type import from the same module — just extend that import line).

Add `dias: DiaAdmin[]` to the component's props type and destructure it, alongside the existing `rutina`, `sesiones`, etc.

- [ ] **Step 2: Replace the `fechaSeleccionada` state with `diaSeleccionadoId` + own `dias` state**

Replace:
```tsx
  // Arranca en hoy: siempre hay un día abierto, así el constructor nunca
  // aparece vacío esperando que elijas algo.
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(() => fechaISO(new Date()));
```
with:
```tsx
  const [dias, setDias] = useState(diasIniciales);
  // Arranca en el primer día pendiente (o el primero que haya, si no queda
  // ninguno pendiente): siempre hay un día abierto, así el constructor nunca
  // aparece vacío esperando que elijas algo.
  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(
    () => dias.find((d) => !d.completado)?.id ?? dias[0]?.id ?? null,
  );

  function recargarDias() {
    listarDiasAlumnoAction(id).then(setDias);
  }
```
(rename the destructured prop to `dias: diasIniciales` in the function signature to make room for the local `dias` state — i.e. in the props destructuring change `dias,` to `dias: diasIniciales,`).

- [ ] **Step 3: Replace `selectorFecha` construction and remove `SelectorSemana`**

Replace:
```tsx
  const selectorFecha = (
    <SelectorSemana rutina={rutina} fechaSeleccionada={fechaSeleccionada} onSeleccionar={setFechaSeleccionada} />
  );
```
with:
```tsx
  const selectorDia = (
    <SelectorSemanaDia
      alumnoId={id}
      dias={dias}
      diaSeleccionadoId={diaSeleccionadoId}
      onSeleccionar={setDiaSeleccionadoId}
      onCambio={recargarDias}
    />
  );
```

Delete the entire `SelectorSemana` function (lines 233-358) and replace it with:
```tsx
/**
 * Navegación semana → día: reemplaza la tira de 7 días por fecha calendario.
 * Cada semana es colapsable; dentro, los días (completados en verde,
 * pendientes en gris) con acciones para agregar el siguiente día/semana,
 * renombrar y reabrir un día completado.
 */
function SelectorSemanaDia({
  alumnoId,
  dias,
  diaSeleccionadoId,
  onSeleccionar,
  onCambio,
}: {
  alumnoId: string;
  dias: DiaAdmin[];
  diaSeleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
  onCambio: () => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const semanas = useMemo(() => {
    const porSemana = new Map<number, DiaAdmin[]>();
    for (const d of dias) {
      const lista = porSemana.get(d.numeroSemana) ?? [];
      lista.push(d);
      porSemana.set(d.numeroSemana, lista);
    }
    return [...porSemana.entries()]
      .sort(([a], [b]) => a - b)
      .map(([numeroSemana, dias]) => ({ numeroSemana, dias: dias.sort((a, b) => a.numeroDia - b.numeroDia) }));
  }, [dias]);

  function agregarDia(numeroSemana: number) {
    setError(null);
    startTransition(async () => {
      const res = await crearDiaAction(alumnoId, numeroSemana, null);
      if (res?.ok) {
        onCambio();
        onSeleccionar(res.id);
      } else {
        setError(res?.error ?? "No se pudo crear el día.");
      }
    });
  }

  function agregarSemana() {
    setError(null);
    startTransition(async () => {
      const proxima = await obtenerProximaSemanaAction(alumnoId);
      const res = await crearDiaAction(alumnoId, proxima, 1);
      if (res?.ok) {
        onCambio();
        onSeleccionar(res.id);
      } else {
        setError(res?.error ?? "No se pudo crear la semana.");
      }
    });
  }

  async function reabrir(dia: DiaAdmin) {
    const ok = await confirm({
      title: "¿Reabrir este día?",
      description: `Se va a borrar lo que el alumno cargó para el Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}. No se puede deshacer.`,
      confirmLabel: "Reabrir",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await reabrirDiaAction(alumnoId, dia.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo reabrir el día.");
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-3">
      {dialog}
      {error && <p className="text-xs text-danger">{error}</p>}

      {semanas.map((semana) => (
        <div key={semana.numeroSemana} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Semana {semana.numeroSemana}</span>
            {semana.dias.length < 5 && (
              <button
                type="button"
                onClick={() => agregarDia(semana.numeroSemana)}
                disabled={pending}
                className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
              >
                <Plus className="h-3 w-3" />
                Día
              </button>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {semana.dias.map((dia) => {
              const seleccionado = dia.id === diaSeleccionadoId;
              return (
                <div key={dia.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSeleccionar(dia.id)}
                    aria-pressed={seleccionado}
                    title={dia.nombre ?? undefined}
                    className={`hover-select flex w-full flex-col items-center gap-0.5 rounded-md p-1.5 text-center transition-colors ${
                      dia.completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"
                    } ${seleccionado ? "ring-2 ring-inset ring-blue-light" : ""}`}
                  >
                    <span className="text-sm font-extrabold">{dia.numeroDia}</span>
                  </button>
                  {dia.completado && (
                    <button
                      type="button"
                      onClick={() => reabrir(dia)}
                      disabled={pending}
                      aria-label={`Reabrir Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}`}
                      title="Reabrir día"
                      className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-surface text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={agregarSemana}
        disabled={pending}
        className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-surface-high py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
      >
        <Plus className="h-3.5 w-3.5" />
        Agregar semana
      </button>
    </section>
  );
}
```

Add `Plus, RotateCcw` to the `lucide-react` import at the top of the file (alongside the existing icons), and add `useMemo, useTransition` if not already imported (the file already imports `useMemo, useState, useTransition` from React per line 3 — confirm and reuse).

- [ ] **Step 4: Update the `ConstructorRutina`/`ControlDia` render block**

Replace:
```tsx
      {modoEdicion ? (
        <ConstructorRutina
          key={fechaSeleccionada}
          alumnoId={id}
          fecha={fechaSeleccionada}
          periodoInicio={alumno.periodoInicio}
          periodoFin={alumno.periodoFin}
          bloquesIniciales={rutina[fechaSeleccionada] ?? []}
          catalogo={catalogo}
          recientes={recientes}
          masUtilizados={masUtilizados}
          entrenados={entrenados}
          plantillas={plantillas}
          plantillasDia={plantillasDia}
          selectorFecha={selectorFecha}
        />
      ) : (
        <ControlDia
          fecha={fechaSeleccionada}
          plan={rutina[fechaSeleccionada] ?? []}
          sesion={sesiones[fechaSeleccionada]}
          catalogo={catalogo}
          selectorFecha={selectorFecha}
        />
      )}
```
with (guarding for `diaSeleccionadoId === null`, e.g. an alumno with zero días yet):
```tsx
      {!diaSeleccionadoId ? (
        <div className="flex flex-col gap-3">
          {selectorDia}
          <p className="rounded-lg bg-surface p-5 text-center text-sm text-muted">
            Todavía no hay ningún día cargado. Agregá la primera semana arriba.
          </p>
        </div>
      ) : modoEdicion ? (
        <ConstructorRutina
          key={diaSeleccionadoId}
          alumnoId={id}
          diaId={diaSeleccionadoId}
          dia={dias.find((d) => d.id === diaSeleccionadoId)!}
          bloquesIniciales={rutina[diaSeleccionadoId] ?? []}
          catalogo={catalogo}
          recientes={recientes}
          masUtilizados={masUtilizados}
          entrenados={entrenados}
          plantillas={plantillas}
          plantillasDia={plantillasDia}
          semanasDisponibles={[...new Set(dias.map((d) => d.numeroSemana))]}
          selectorDia={selectorDia}
          onRenombrado={recargarDias}
        />
      ) : (
        <ControlDia
          dia={dias.find((d) => d.id === diaSeleccionadoId)!}
          plan={rutina[diaSeleccionadoId] ?? []}
          sesion={sesiones[diaSeleccionadoId]}
          catalogo={catalogo}
          selectorDia={selectorDia}
        />
      )}
```

(`periodoInicio`/`periodoFin` props are dropped from `ConstructorRutina` — they were only used by the old `BotonDuplicarDia`'s month-calendar to grey out out-of-period dates, which no longer exists in the semana-based duplicate picker built in Task 13.)

- [ ] **Step 5: Manual verification**

Run `npx tsc --noEmit`. Expected: errors remaining in `ConstructorRutina.tsx`/`ControlDia.tsx` until Tasks 13-14 update their prop signatures to match.

- [ ] **Step 6: Commit**

```bash
git add "app/admin/entrenamientos/alumnos/[id]/AlumnoDetalle.tsx"
git commit -m "Reemplazar SelectorSemana por dia_id con SelectorSemanaDia (agregar/reabrir dia)"
```

---

### Task 13: `ConstructorRutina.tsx` — `diaId` props, semana-based duplicate picker, reabrir día button

**Files:**
- Modify: `app/admin/entrenamientos/constructor/ConstructorRutina.tsx`

**Interfaces:**
- Consumes: `DiaAdmin` (Task 4), `renombrarDiaAction`, `duplicarRutinaDiaAction`, `guardarRutinaDiaAction` (Task 10, signature already updated).
- Produces: `ConstructorRutina` props change from `{ fecha, periodoInicio, periodoFin, selectorFecha }` to `{ diaId, dia: DiaAdmin, semanasDisponibles: number[], selectorDia, onRenombrado }`.

This task changes only the day-identity plumbing and the two date-specific buttons (`BotonDuplicarDia`, plus a new `BotonRenombrarDia`/`BotonReabrirDia`) — the drag-and-drop mechanics, block/exercise editing, and template application (`aplicarPlantilla`, `aplicarPlantillaDia`) are untouched, since none of them reference `fecha`.

- [ ] **Step 1: Update the component's props**

Replace the props destructuring and type (lines 62-90):
```tsx
export function ConstructorRutina({
  alumnoId,
  fecha,
  periodoInicio,
  periodoFin,
  bloquesIniciales,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  plantillas: plantillasIniciales,
  plantillasDia: plantillasDiaIniciales,
  selectorFecha,
}: {
  alumnoId: string;
  fecha: string;
  /** Período de acceso del alumno: acota qué días se pueden elegir al duplicar. */
  periodoInicio: string | null;
  periodoFin: string | null;
  bloquesIniciales: BloquePlanificado[];
  catalogo: Ejercicio[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  /** Selector de día, va arriba de la columna del medio. */
  selectorFecha?: React.ReactNode;
}) {
```
with:
```tsx
export function ConstructorRutina({
  alumnoId,
  diaId,
  dia,
  bloquesIniciales,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  plantillas: plantillasIniciales,
  plantillasDia: plantillasDiaIniciales,
  semanasDisponibles,
  selectorDia,
  onRenombrado,
}: {
  alumnoId: string;
  diaId: string;
  dia: DiaAdmin;
  bloquesIniciales: BloquePlanificado[];
  catalogo: Ejercicio[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  /** Semanas ya existentes del alumno, para el selector de destino al duplicar. */
  semanasDisponibles: number[];
  /** Selector de semana/día, va arriba de la columna del medio. */
  selectorDia?: React.ReactNode;
  onRenombrado: () => void;
}) {
```
Add `import type { DiaAdmin } from "@/lib/rutina-admin";` and `import { renombrarDiaAction, duplicarRutinaDiaAction, guardarRutinaDiaAction } from "../actions";` (extend the existing `"../actions"` import to include `renombrarDiaAction`).

- [ ] **Step 2: Replace `fechaLegible(fecha)` header with semana/día + rename button**

Delete the `fechaLegible` function (lines 55-60, no longer needed).

Replace:
```tsx
              <h3 className="flex items-baseline gap-2 font-bold text-ink">
                {fechaLegible(fecha)}
                <span className="text-xs font-normal text-muted">
```
with:
```tsx
              <h3 className="flex items-baseline gap-2 font-bold text-ink">
                Semana {dia.numeroSemana} · Día {dia.numeroDia}
                {dia.nombre && <span className="text-blue-light">{dia.nombre}</span>}
                <span className="text-xs font-normal text-muted">
```
and add a `<BotonRenombrarDia alumnoId={alumnoId} dia={dia} onRenombrado={onRenombrado} />` button next to `BotonGuardarDiaComoPlantilla`/`BotonDuplicarDia` in the header's button row.

- [ ] **Step 3: Update the hidden form fields**

Replace:
```tsx
        <input type="hidden" name="alumnoId" value={alumnoId} />
        <input type="hidden" name="fecha" value={fecha} />
```
with:
```tsx
        <input type="hidden" name="alumnoId" value={alumnoId} />
        <input type="hidden" name="diaId" value={diaId} />
```

- [ ] **Step 4: Rewrite `BotonDuplicarDia` to pick destination semanas instead of a month calendar**

Replace the whole `BotonDuplicarDia` function (lines 886-1086) and its `alumnoId, fecha, periodoInicio, periodoFin, disabled, disabledReason` usage in the parent (lines 356-369) with:
```tsx
                <BotonDuplicarDia
                  alumnoId={alumnoId}
                  diaId={diaId}
                  semanasDisponibles={semanasDisponibles}
                  disabled={totalEjercicios === 0 || hayCambios}
                  disabledReason={
                    hayCambios
                      ? "Guardá los cambios de este día antes de duplicarlo."
                      : totalEjercicios === 0
                        ? "Este día no tiene ejercicios para duplicar."
                        : undefined
                  }
                />
```
```tsx
/**
 * Copia la rutina ya guardada de este día a otras semanas, creando SIEMPRE un
 * día nuevo en cada una (nunca sobreescribe un día existente) en el próximo
 * número de día libre de esa semana.
 */
function BotonDuplicarDia({
  alumnoId,
  diaId,
  semanasDisponibles,
  disabled,
  disabledReason,
}: {
  alumnoId: string;
  diaId: string;
  semanasDisponibles: number[];
  disabled: boolean;
  disabledReason?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [semanas, setSemanas] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, [abierto]);

  function abrir() {
    setSemanas(new Set());
    setError(null);
    setExito(null);
    setAbierto(true);
  }

  function toggleSemana(n: number) {
    setSemanas((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  }

  function confirmar() {
    if (semanas.size === 0) {
      setError("Elegí al menos una semana.");
      return;
    }
    setError(null);
    setExito(null);
    startTransition(async () => {
      const res = await duplicarRutinaDiaAction(alumnoId, diaId, [...semanas]);
      if (res?.ok) {
        setExito(`Duplicado a ${semanas.size} semana${semanas.size > 1 ? "s" : ""}.`);
        setSemanas(new Set());
      } else {
        setError(res?.error ?? "No se pudo duplicar.");
      }
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={abrir}
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
      >
        <CopyPlus className="h-3.5 w-3.5" />
        Duplicar a otras semanas
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-20 mt-1.5 flex w-72 flex-col gap-3 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Duplicar a otras semanas</span>
            <span className="text-xs text-muted">
              Se crea un día nuevo (con el mismo contenido) en cada semana elegida, en su próximo número de día libre.
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {semanasDisponibles.map((n) => {
              const seleccionada = semanas.has(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleSemana(n)}
                  aria-pressed={seleccionada}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    seleccionada ? "bg-blue text-ink" : "bg-surface text-body hover:bg-surface/70"
                  }`}
                >
                  Semana {n}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="flex items-center gap-1.5 text-xs text-danger">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
          {exito && (
            <p className="flex items-center gap-1.5 text-xs text-blue-light">
              <Check className="h-3.5 w-3.5 shrink-0" />
              {exito}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmar}
              disabled={pending || semanas.size === 0}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                `Duplicar${semanas.size > 0 ? ` a ${semanas.size}` : ""}`
              )}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
```
Remove the now-unused `NOMBRES_MES` constant (lines 876-879) and the `ChevronLeft, ChevronRight, Calendar` icons if no longer referenced elsewhere in the file (keep `Calendar` — it's still used by `BotonGuardarDiaComoPlantilla`).

- [ ] **Step 5: Add `BotonRenombrarDia`**

Add this new function near `BotonDuplicarDia`:
```tsx
function BotonRenombrarDia({
  alumnoId,
  dia,
  onRenombrado,
}: {
  alumnoId: string;
  dia: DiaAdmin;
  onRenombrado: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(dia.nombre ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await renombrarDiaAction(alumnoId, dia.id, nombre);
      if (res?.ok) {
        setAbierto(false);
        onRenombrado();
      } else {
        setError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
      >
        Nombrar día
      </button>
      {abierto && (
        <div className="absolute left-0 top-full z-20 mt-1.5 flex w-56 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            placeholder="Ej: Piernas"
            className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
```

Note: "reabrir día" is deliberately NOT duplicated here — it already lives in `SelectorSemanaDia` (Task 12) next to each completed día's badge, which is the right place for it (it's a day-list action, not a day-content action, and a completed día is never open in `ConstructorRutina` anyway since the RPC now rejects saves against it).

- [ ] **Step 6: Manual verification**

Run `npx tsc --noEmit`. Expected: no errors in this file.

- [ ] **Step 7: Commit**

```bash
git add app/admin/entrenamientos/constructor/ConstructorRutina.tsx
git commit -m "ConstructorRutina: diaId en vez de fecha, duplicar por semana, boton nombrar dia"
```

---

### Task 14: `ControlDia.tsx` — prop rename only

**Files:**
- Modify: `app/admin/entrenamientos/alumnos/[id]/ControlDia.tsx`

**Interfaces:**
- Produces: `ControlDia({ dia: DiaAdmin, plan, sesion, catalogo, selectorDia })` replacing `{ fecha, plan, sesion, catalogo, selectorFecha }`.

- [ ] **Step 1: Update props and header**

Replace:
```tsx
export function ControlDia({
  fecha,
  plan,
  sesion,
  catalogo,
  selectorFecha,
}: {
  fecha: string;
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  catalogo: Ejercicio[];
  selectorFecha?: React.ReactNode;
}) {
```
with:
```tsx
export function ControlDia({
  dia,
  plan,
  sesion,
  catalogo,
  selectorDia,
}: {
  dia: DiaAdmin;
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  catalogo: Ejercicio[];
  selectorDia?: React.ReactNode;
}) {
```
Add `import type { DiaAdmin } from "@/lib/rutina-admin";`.

Replace:
```tsx
      {selectorFecha}

      <h3 className="px-1 font-bold text-ink">{fechaLegible(fecha)}</h3>
```
with:
```tsx
      {selectorDia}

      <h3 className="px-1 font-bold text-ink">
        Semana {dia.numeroSemana} · Día {dia.numeroDia}
        {dia.nombre && <span className="ml-2 text-blue-light">{dia.nombre}</span>}
      </h3>
```
Delete the now-unused `fechaLegible` function (lines 13-18).

- [ ] **Step 2: Manual verification**

Run `npx tsc --noEmit` across the whole repo. Expected: **zero errors** — this is the last file in the chain, so this is the point where the full rewrite should type-check clean end to end.

- [ ] **Step 3: Commit**

```bash
git add "app/admin/entrenamientos/alumnos/[id]/ControlDia.tsx"
git commit -m "ControlDia: dia (semana/numero/nombre) en vez de fecha"
```

---

### Task 15: End-to-end manual verification

**Files:** none (verification only).

- [ ] **Step 1: Start the dev server**

Run: `npm run dev`

- [ ] **Step 2: Admin flow**

Log in to `/admin`, open a test alumno, confirm: "Agregar semana" creates Semana 1 · Día 1; "+ Día" adds Día 2/3 up to 5 (button disappears at 5); building a routine and clicking "Confirmar cambios" saves; "Duplicar a otras semanas" creates a new día in the chosen semana(s) without touching the original; renaming a día shows the name next to "Semana N · Día M"; completing a día as a student (next step) then returning to admin shows it green with a reopen (↺) icon that, after confirming, clears its sesión and makes it editable again.

- [ ] **Step 3: Student flow**

Log in as that alumno at `/entrenamientos`: confirm all semanas/días are visible and navigable regardless of order; opening a pending día shows `RegistrarEntrenamiento`; submitting "Terminar entrenamiento" with full data succeeds, flips the día to `PlanSoloLectura`, and a second submit attempt (e.g. via browser back + resubmit) is rejected server-side; opening a día out of numeric order (e.g. Día 3 before Día 2) works with no error.

- [ ] **Step 4: Historial**

Visit `/entrenamientos/historial`: confirm the heatmap shows only green/grey (no red "no completado" cells) and today's completed días show up on the correct Argentina calendar day (not shifted by a UTC offset).

- [ ] **Step 5: No commit for this task (verification only)**

---

## Self-Review Notes

- **Spec coverage:** every requirement in `2026-07-27-entrenamiento-semana-dia-design.md` maps to a task — data model (Task 1), admin flow incl. reabrir/duplicar/nombrar (Tasks 4, 10, 12, 13), student flow incl. any-order completion and permanent lock (Tasks 3, 5, 6, 7, 8), heatmap/racha via `created_at` (Tasks 2, 3, 9), reset of test data (Task 1).
- **Deviations from the spec worth flagging to the user when reviewing the finished work:** (1) `rutina_ejercicios.fecha` turned out to be actively used by two functions being rewritten anyway (`getResumenEntrenamiento`, `getCalendarioActividad`) rather than vestigial as the spec left open — it's dropped without replacement since nothing needs it post-rewrite (Task 1, Step 2 DDL). (2) The old racha algorithm required a "planned day" match; since plans no longer have per-day dates, Task 3's `calcularRacha` simplifies to "consecutive real calendar days with at least one completed sesión" — same spirit, simpler rule. (3) The racha-pulse celebration animation and the client-side week-pagination fetch (`obtenerSemanaAction`) are dropped, not ported, since the whole plan now renders server-side upfront (Task 6 note).
- **Type consistency checked:** `DiaAdmin`, `EntrenamientoDia`/`EntrenamientoSemana`/`PlanAlumno`, and the `guardarRutinaDia`/`duplicarRutinaDia` signatures are used identically across Tasks 3-4 (lib) and Tasks 5-14 (actions/UI) — `diaId` naming is consistent everywhere (no `dia_id`/`diaId` mismatch across the client/server boundary).
