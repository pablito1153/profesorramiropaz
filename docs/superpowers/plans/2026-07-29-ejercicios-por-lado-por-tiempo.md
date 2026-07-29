# Ejercicios "por lado" y "por tiempo" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the admin mark an exercise as unilateral ("por lado") and/or timed in seconds ("por tiempo") when adding it to a routine or template, per `docs/superpowers/specs/2026-07-29-ejercicios-por-lado-por-tiempo-design.md`.

**Architecture:** Two new columns (`por_lado boolean`, `tipo_medida text`) on `rutina_ejercicios`, `plantilla_ejercicios`, `plantilla_dia_ejercicios`, and (denormalized, copied at save time) `sesion_ejercicios`. The RPC `guardar_rutina_dia` reads/writes/returns them like it already does `series`/`repeticiones`. All TS types that mirror an "ejercicio en una rutina/plantilla" row grow `porLado: boolean` and `tipoMedida: TipoMedida`. Display goes through one shared formatter in `lib/repeticiones.ts`.

**Tech Stack:** Next.js 16 App Router, Supabase (Postgres + RLS + RPC), TypeScript, React 19 (`useActionState`, server actions). No test framework in this repo (no jest/vitest, no `test` script) — verification is `npx tsc --noEmit`, `npm run lint`, direct SQL checks via `mcp__supabase__execute_sql`, and manual walk-throughs via the dev server.

## Global Constraints

- All SQL is applied via `mcp__supabase__apply_migration` — this project's existing convention, no local `.sql` files (see the semana/día plan, Task 1, for precedent).
- `por_lado`/`tipo_medida` are set **per use** (per `rutina_ejercicios`/`plantilla_ejercicios`/`plantilla_dia_ejercicios` row), never on the `ejercicios` catalog table. The same catalog exercise can be bilateral in one routine and unilateral in another.
- `sesion_ejercicios.por_lado`/`tipo_medida` are a **denormalized copy** taken at the moment `guardarSesionAction` inserts the row — never backfilled/re-read from `rutina_ejercicios` later, because `sesion_ejercicios.rutina_ejercicio_id` goes `NULL` (`ON DELETE SET NULL`) once that routine row is edited/deleted, which happens routinely week to week.
- `tipo_medida` is a TS union `"repeticiones" | "tiempo"`, exported once from `lib/repeticiones.ts` as `TipoMedida`, imported everywhere else — do not redeclare the union in multiple files.
- The alumno never gets a second input for the "other side" — one numeric field per serie, same as today, just relabeled Reps→Seg when `tipoMedida === "tiempo"`. Do not add per-side inputs.
- Every new/changed function signature listed in a task's **Produces** must be used with that exact name/shape by the later tasks that consume it — do not rename en route.
- Display format (already approved by the user in brainstorming): `{series}x{repeticiones}` + suffix, where the suffix is `""` (normal), `"x2"` (por lado), `"s"` (por tiempo), `"sx2"` (both). See Task 2 for the exact function.

---

### Task 1: Database migration — new columns + `guardar_rutina_dia` RPC

**Files:**
- No repo files — applied via `mcp__supabase__apply_migration`.

**Interfaces:**
- Produces: `rutina_ejercicios.por_lado boolean not null default false`, `rutina_ejercicios.tipo_medida text not null default 'repeticiones'` (same two columns on `plantilla_ejercicios`, `plantilla_dia_ejercicios`, `sesion_ejercicios`); RPC `guardar_rutina_dia(p_alumno_id uuid, p_dia_id uuid, p_bloques jsonb) returns jsonb` now reads `porLado`/`tipoMedida` keys from each ejercicio object in `p_bloques` and returns them in the same casing in its result.
- Consumes: existing tables/RPC as they are today (see spec's "Modelo de datos" section for the current `guardar_rutina_dia` body, already fetched during brainstorming).

- [ ] **Step 1: Confirm current row counts (safety check, this touches live tables)**

Run via `mcp__supabase__execute_sql`:
```sql
select
  (select count(*) from rutina_ejercicios) as rutina_ejercicios,
  (select count(*) from plantilla_ejercicios) as plantilla_ejercicios,
  (select count(*) from plantilla_dia_ejercicios) as plantilla_dia_ejercicios,
  (select count(*) from sesion_ejercicios) as sesion_ejercicios;
```
Expected roughly: `rutina_ejercicios = 145`, `plantilla_ejercicios = 2`, `plantilla_dia_ejercicios = 0`, `sesion_ejercicios = 13` (from the counts seen during brainstorming). This is an `ADD COLUMN ... DEFAULT` migration, not destructive, but confirm nothing looks wildly different before proceeding.

- [ ] **Step 2: Apply the migration**

Call `mcp__supabase__apply_migration` with `name: "agregar_por_lado_y_tipo_medida"` and this SQL:

```sql
-- 1. Columnas nuevas en los 3 lugares donde vive series/repeticiones de una
--    rutina/plantilla, más el registro denormalizado en sesion_ejercicios.
alter table rutina_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

alter table plantilla_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

alter table plantilla_dia_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

alter table sesion_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

-- 2. guardar_rutina_dia: lee/guarda/devuelve porLado y tipoMedida igual que
--    series/repeticiones. Sin más validación cruzada: cualquier combinación
--    de los dos flags es válida.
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
  v_por_lado          boolean;
  v_tipo_medida       text;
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
      v_por_lado     := coalesce((v_ejercicio->>'porLado')::boolean, false);
      v_tipo_medida  := coalesce(nullif(v_ejercicio->>'tipoMedida', ''), 'repeticiones');

      if v_series is null or v_series <= 0 or v_repeticiones is null or v_repeticiones !~ '^[0-9]+(-[0-9]+)*$' then
        raise exception 'Series y repeticiones tienen que ser válidas.';
      end if;
      if v_repeticiones like '%-%' and array_length(string_to_array(v_repeticiones, '-'), 1) <> v_series then
        raise exception 'La cantidad de repeticiones por serie tiene que coincidir con las series.';
      end if;
      if v_tipo_medida not in ('repeticiones', 'tiempo') then
        raise exception 'Tipo de medida inválido.';
      end if;
      if v_ejercicio->>'ejercicioId' is null then
        raise exception 'Falta el ejercicio en una de las tarjetas.';
      end if;

      if v_ejercicio->>'id' is null then
        insert into rutina_ejercicios
          (alumno_id, bloque_id, ejercicio_id, series, repeticiones, observaciones, orden, por_lado, tipo_medida)
        values
          (p_alumno_id, v_bloque_id, (v_ejercicio->>'ejercicioId')::uuid,
           v_series, v_repeticiones, v_observaciones, v_orden_ejercicio, v_por_lado, v_tipo_medida)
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
               por_lado      = v_por_lado,
               tipo_medida   = v_tipo_medida,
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
                        'observaciones', re.observaciones,
                        'porLado', re.por_lado,
                        'tipoMedida', re.tipo_medida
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

- [ ] **Step 3: Verify the columns and defaults**

Run via `mcp__supabase__execute_sql`:
```sql
select column_name, data_type, column_default, is_nullable
from information_schema.columns
where table_name in ('rutina_ejercicios', 'plantilla_ejercicios', 'plantilla_dia_ejercicios', 'sesion_ejercicios')
  and column_name in ('por_lado', 'tipo_medida')
order by table_name, column_name;
```
Expected: 8 rows (2 columns × 4 tables), `por_lado` type `boolean` default `false`, `tipo_medida` type `text` default `'repeticiones'::text`, both `is_nullable = 'NO'`.

- [ ] **Step 4: Verify existing rows got the default (no NULLs, no data loss)**

```sql
select count(*) filter (where por_lado is null or tipo_medida is null) as nulos,
       count(*) filter (where por_lado = false and tipo_medida = 'repeticiones') as por_defecto,
       count(*) as total
from rutina_ejercicios;
```
Expected: `nulos = 0`, `por_defecto = total` (every pre-existing row keeps today's behavior).

---

### Task 2: `lib/repeticiones.ts` — `TipoMedida` type and the shared formatter

**Files:**
- Modify: `lib/repeticiones.ts`

**Interfaces:**
- Produces: `export type TipoMedida = "repeticiones" | "tiempo";`, `export function parsearTipoMedida(valor: unknown): TipoMedida | null` (validates an unknown FormData/JSON value — the one shared implementation Tasks 6 and 7 both import instead of redeclaring), `export function sufijoMedida(opciones?: { porLado?: boolean; tipoMedida?: TipoMedida }): string`, `formatearRepeticiones(series: number, repeticiones: string, opciones?: { porLado?: boolean; tipoMedida?: TipoMedida }): string` (same name, new optional 3rd param — old 2-arg call sites keep compiling and keep producing the exact same output).
- Consumes: nothing new (pure functions, no imports added).

- [ ] **Step 1: Add `TipoMedida` and `sufijoMedida`, extend `formatearRepeticiones`**

Add near the top of the file, after the doc comment block (after line 8):
```ts
export type TipoMedida = "repeticiones" | "tiempo";

const TIPOS_MEDIDA_VALIDOS: readonly TipoMedida[] = ["repeticiones", "tiempo"];

/** Valida un valor de forma desconocida (ej. FormData/JSON) como TipoMedida; null si no matchea. */
export function parsearTipoMedida(valor: unknown): TipoMedida | null {
  return typeof valor === "string" && (TIPOS_MEDIDA_VALIDOS as readonly string[]).includes(valor)
    ? (valor as TipoMedida)
    : null;
}

type OpcionesMedida = { porLado?: boolean; tipoMedida?: TipoMedida };

/** "x2" si es por lado, "s" si es por tiempo, "sx2" si las dos, "" si ninguna. */
export function sufijoMedida(opciones?: OpcionesMedida): string {
  const tiempo = opciones?.tipoMedida === "tiempo";
  const lado = opciones?.porLado ?? false;
  return `${tiempo ? "s" : ""}${lado ? "x2" : ""}`;
}
```

Replace the existing `formatearRepeticiones` function (currently):
```ts
/** "4x10" para uniforme; el detalle tal cual ("8-8-6-4") para variable, ahí la cantidad de series ya se lee sola. */
export function formatearRepeticiones(series: number, repeticiones: string): string {
  return esRepeticionesVariable(repeticiones) ? repeticiones : `${series}x${repeticiones}`;
}
```
with:
```ts
/**
 * "4x10" para uniforme; el detalle tal cual ("8-8-6-4") para variable, ahí la
 * cantidad de series ya se lee sola. `opciones` agrega el sufijo de unidad:
 * "x2" (por lado), "s" (por tiempo, en segundos), "sx2" (las dos), a partir
 * de lib/repeticiones.ts:sufijoMedida.
 */
export function formatearRepeticiones(series: number, repeticiones: string, opciones?: OpcionesMedida): string {
  const base = esRepeticionesVariable(repeticiones) ? repeticiones : `${series}x${repeticiones}`;
  return `${base}${sufijoMedida(opciones)}`;
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors (existing 2-arg call sites to `formatearRepeticiones` still match the new optional-3rd-param signature).

- [ ] **Step 3: Commit**

```bash
git add lib/repeticiones.ts
git commit -m "Agregar TipoMedida y sufijo x2/s a formatearRepeticiones"
```

---

### Task 3: `lib/rutinas.ts` — types and student-facing queries

**Files:**
- Modify: `lib/rutinas.ts`

**Interfaces:**
- Consumes: `TipoMedida` from `./repeticiones` (Task 2).
- Produces: `EjercicioPlanificado.porLado: boolean`, `EjercicioPlanificado.tipoMedida: TipoMedida`; `EjercicioRegistrado.porLado: boolean`, `EjercicioRegistrado.tipoMedida: TipoMedida`; `SesionHistorial.porLado: boolean`, `SesionHistorial.tipoMedida: TipoMedida`. Read by Task 12/13 (`RegistrarEntrenamiento.tsx`, `PlanSoloLectura.tsx`, `historial/page.tsx`).

- [ ] **Step 1: Import `TipoMedida` and extend the planificado/registrado types**

At the top of `lib/rutinas.ts`, change:
```ts
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp, inicioDeDiaArgentinaISO, numeroSemanaActiva } from "./fecha";
```
to:
```ts
import { hoyArgentina, fechaISO, fechaISODesdeTimestamp, inicioDeDiaArgentinaISO, numeroSemanaActiva } from "./fecha";
import type { TipoMedida } from "./repeticiones";
```

Change:
```ts
export type EjercicioPlanificado = {
  id: string; // rutina_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  media: MediaEjercicio[];
};
```
to:
```ts
export type EjercicioPlanificado = {
  id: string; // rutina_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  media: MediaEjercicio[];
  /** Objetivo por lado (el alumno lo hace de los dos lados) en vez de bilateral. */
  porLado: boolean;
  /** "repeticiones" (default) o "tiempo" — en ese caso `repeticiones` son segundos. */
  tipoMedida: TipoMedida;
};
```

Change:
```ts
export type EjercicioRegistrado = {
  rutinaEjercicioId: string | null;
  ejercicioId: string;
  nombre: string;
  series: SerieRegistrada[];
  rpe: number | null;
  comentario: string | null;
};
```
to:
```ts
export type EjercicioRegistrado = {
  rutinaEjercicioId: string | null;
  ejercicioId: string;
  nombre: string;
  series: SerieRegistrada[];
  rpe: number | null;
  comentario: string | null;
  /** Copiado de sesion_ejercicios al momento de guardar — no se re-lee de rutina_ejercicios (ver Global Constraints). */
  porLado: boolean;
  tipoMedida: TipoMedida;
};
```

- [ ] **Step 2: `getPlanAlumno` — select and map the new columns**

In `getPlanAlumno`, change the `rutina_bloques` select (currently):
```ts
    supabase
      .from("rutina_bloques")
      .select(
        "id, dia_id, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, valor)))",
      )
```
to:
```ts
    supabase
      .from("rutina_bloques")
      .select(
        "id, dia_id, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, por_lado, tipo_medida, ejercicio_id, ejercicios(nombre, ejercicio_media(id, tipo, valor)))",
      )
```

Change the `sesiones` select (currently):
```ts
    supabase
      .from("sesiones")
      .select(
        "dia_id, comentario, created_at, sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, rpe, comentario, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
      )
```
to:
```ts
    supabase
      .from("sesiones")
      .select(
        "dia_id, comentario, created_at, sesion_ejercicios(id, ejercicio_id, rutina_ejercicio_id, rpe, comentario, por_lado, tipo_medida, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
      )
```

Change the local `EjercicioRow` type (bloques) from:
```ts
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
```
to:
```ts
  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    por_lado: boolean;
    tipo_medida: TipoMedida;
    ejercicio_id: string;
    ejercicios:
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }
      | { nombre: string; ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string }[] | null }[]
      | null;
  };
```

In the `.map((re) => ...)` that builds `EjercicioPlanificado`, add the two fields to the returned object (right after `observaciones: re.observaciones,`):
```ts
          observaciones: re.observaciones,
          porLado: re.por_lado,
          tipoMedida: re.tipo_medida,
```

Change the local `SesionRow` type from:
```ts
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
```
to:
```ts
  type SesionRow = {
    dia_id: string;
    comentario: string | null;
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      rutina_ejercicio_id: string | null;
      rpe: number | null;
      comentario: string | null;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };
```

In the `.map((se) => ...)` that builds `EjercicioRegistrado` (inside the `sesionPorDia.set(...)` block), add the two fields right after `comentario: se.comentario,`:
```ts
          comentario: se.comentario,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
```

- [ ] **Step 3: `getHistorialEjercicios` — carry the unit onto `SesionHistorial`**

Change:
```ts
export type SerieHistorial = { numeroSerie: number; peso: number; repeticiones: number };
export type SesionHistorial = { fecha: string; series: SerieHistorial[] };
```
to:
```ts
export type SerieHistorial = { numeroSerie: number; peso: number; repeticiones: number };
export type SesionHistorial = { fecha: string; series: SerieHistorial[]; porLado: boolean; tipoMedida: TipoMedida };
```

In `getHistorialEjercicios`, change the select (currently):
```ts
  const { data } = await supabase
    .from("sesiones")
    .select(
      "created_at, sesion_ejercicios(ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });
```
to:
```ts
  const { data } = await supabase
    .from("sesiones")
    .select(
      "created_at, sesion_ejercicios(ejercicio_id, por_lado, tipo_medida, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });
```

Change the local `Row` type from:
```ts
  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };
```
to:
```ts
  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };
```

In the loop body, change:
```ts
      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({ fecha, series });
        entrada.mejorPeso = Math.max(entrada.mejorPeso, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{ fecha, series }],
        });
      }
```
to:
```ts
      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({ fecha, series, porLado: se.por_lado, tipoMedida: se.tipo_medida });
        entrada.mejorPeso = Math.max(entrada.mejorPeso, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{ fecha, series, porLado: se.por_lado, tipoMedida: se.tipo_medida }],
        });
      }
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: errors in files that construct `EjercicioPlanificado`/`EjercicioRegistrado`/`SesionHistorial` without the new fields (namely `lib/rutina-admin.ts`, fixed in Task 4) — that's expected at this point in the plan. No errors inside `lib/rutinas.ts` itself.

- [ ] **Step 5: Commit**

```bash
git add lib/rutinas.ts
git commit -m "Agregar porLado/tipoMedida a los tipos y queries de lib/rutinas.ts"
```

---

### Task 4: `lib/rutina-admin.ts` — admin queries and `guardarRutinaDia`

**Files:**
- Modify: `lib/rutina-admin.ts`

**Interfaces:**
- Consumes: `TipoMedida` from `./repeticiones`; `EjercicioPlanificado`/`EjercicioRegistrado` from `./rutinas` (both now require `porLado`/`tipoMedida`, Task 3).
- Produces: `EjercicioBorradorPayload.porLado: boolean`, `EjercicioBorradorPayload.tipoMedida: TipoMedida` (consumed by Task 6's `parsearBorrador`); `obtenerRutinaAlumno`, `obtenerSesionesAlumno`, `obtenerHistorialEjerciciosAlumno` return the new fields; `guardarRutinaDia` passes them through to/from the RPC.

- [ ] **Step 1: Import `TipoMedida`**

Change:
```ts
import type {
  BloquePlanificado,
  EjercicioPlanificado,
  HistorialEjercicio,
  MediaEjercicio,
  SesionRegistrada,
} from "./rutinas";
```
to:
```ts
import type {
  BloquePlanificado,
  EjercicioPlanificado,
  HistorialEjercicio,
  MediaEjercicio,
  SesionRegistrada,
} from "./rutinas";
import type { TipoMedida } from "./repeticiones";
```

- [ ] **Step 2: `obtenerRutinaAlumno` — select and map**

Change the select (currently):
```ts
  const { data } = await supabaseAdmin
    .from("rutina_bloques")
    .select(
      "id, dia_id, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre))",
    )
```
to:
```ts
  const { data } = await supabaseAdmin
    .from("rutina_bloques")
    .select(
      "id, dia_id, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, por_lado, tipo_medida, ejercicio_id, ejercicios(nombre))",
    )
```

Change the local `EjercicioRow` type from:
```ts
  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    ejercicio_id: string;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };
```
to:
```ts
  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: string;
    orden: number;
    observaciones: string | null;
    por_lado: boolean;
    tipo_medida: TipoMedida;
    ejercicio_id: string;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };
```

In the `.map((re) => ...)` that builds `EjercicioPlanificado`, add after `observaciones: re.observaciones,`:
```ts
          observaciones: re.observaciones,
          porLado: re.por_lado,
          tipoMedida: re.tipo_medida,
```

- [ ] **Step 3: `obtenerSesionesAlumno` — select and map**

Change the select (currently):
```ts
  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "dia_id, comentario, created_at, sesion_ejercicios(ejercicio_id, rutina_ejercicio_id, rpe, comentario, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
```
to:
```ts
  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "dia_id, comentario, created_at, sesion_ejercicios(ejercicio_id, rutina_ejercicio_id, rpe, comentario, por_lado, tipo_medida, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
```

Change the local `Row` type from:
```ts
  type Row = {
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
```
to:
```ts
  type Row = {
    dia_id: string;
    comentario: string | null;
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      rutina_ejercicio_id: string | null;
      rpe: number | null;
      comentario: string | null;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };
```

In the `.map((se) => ...)` that builds each `EjercicioRegistrado`, add after `comentario: se.comentario,`:
```ts
          comentario: se.comentario,
          porLado: se.por_lado,
          tipoMedida: se.tipo_medida,
```

- [ ] **Step 4: `obtenerHistorialEjerciciosAlumno` — select and map onto `SesionHistorial`**

Change the select (currently):
```ts
  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "created_at, sesion_ejercicios(ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });
```
to:
```ts
  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "created_at, sesion_ejercicios(ejercicio_id, por_lado, tipo_medida, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: false });
```

Change the local `Row` type from:
```ts
  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };
```
to:
```ts
  type Row = {
    created_at: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      por_lado: boolean;
      tipo_medida: TipoMedida;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };
```

Change the two `entrada.sesiones.push`/`sesiones: [...]` sites (same pattern as Task 3 Step 3) from `{ fecha, series }` to `{ fecha, series, porLado: se.por_lado, tipoMedida: se.tipo_medida }` — both occurrences in this function's loop body.

- [ ] **Step 5: `EjercicioBorradorPayload` and `guardarRutinaDia` — carry the flags to/from the RPC**

Change:
```ts
export type EjercicioBorradorPayload = {
  id: string | null;
  ejercicioId: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
};
```
to:
```ts
export type EjercicioBorradorPayload = {
  id: string | null;
  ejercicioId: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
};
```

In `guardarRutinaDia`, change the local `BloqueRpc` type from:
```ts
  type BloqueRpc = {
    id: string;
    nombre: string;
    orden: number;
    ejercicios: {
      id: string;
      ejercicioId: string;
      nombre: string;
      series: number;
      repeticiones: string;
      orden: number;
      observaciones: string | null;
    }[];
  };
```
to:
```ts
  type BloqueRpc = {
    id: string;
    nombre: string;
    orden: number;
    ejercicios: {
      id: string;
      ejercicioId: string;
      nombre: string;
      series: number;
      repeticiones: string;
      orden: number;
      observaciones: string | null;
      porLado: boolean;
      tipoMedida: TipoMedida;
    }[];
  };
```

Change the `.map((e) => ...)` that builds the returned `BloquePlanificado[]`, adding after `observaciones: e.observaciones,`:
```ts
      observaciones: e.observaciones,
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
```
(the RPC already sends the JSON body — `p_bloques: bloques` — unchanged; `bloques` is `BloqueBorradorPayload[]` which nests `EjercicioBorradorPayload[]`, already carrying `porLado`/`tipoMedida` from Step 5's type change, and the Supabase JS client serializes the object as-is, so the JSON key names sent to Postgres are exactly `porLado`/`tipoMedida` — matching what the RPC reads in Task 1.)

- [ ] **Step 6: Type-check**

Run: `npx tsc --noEmit`
Expected: errors remain only in files not yet touched by this plan (constructor UI, plantillas lib/UI, session-save action) — no errors inside `lib/rutina-admin.ts` or `lib/rutinas.ts`.

- [ ] **Step 7: Commit**

```bash
git add lib/rutina-admin.ts
git commit -m "Agregar porLado/tipoMedida a lib/rutina-admin.ts (queries + guardarRutinaDia)"
```

---

### Task 5: `lib/plantillas-admin.ts` and `lib/plantillas-dia-admin.ts` — plantilla CRUD

**Files:**
- Modify: `lib/plantillas-admin.ts`
- Modify: `lib/plantillas-dia-admin.ts`

**Interfaces:**
- Consumes: `TipoMedida` from `./repeticiones`.
- Produces: `EjercicioPlantilla.porLado`/`.tipoMedida`, `EjercicioPlantillaDia.porLado`/`.tipoMedida`; `crearPlantillaDesdeEjercicios(nombre, ejercicios: { ejercicioId, series, repeticiones, porLado, tipoMedida }[])`; `crearPlantillaDiaDesdeBloques(nombre, bloques: { nombre, ejercicios: { ejercicioId, series, repeticiones, porLado, tipoMedida }[] }[])`; `agregarEjercicioPlantilla(plantillaId, ejercicioId, series, repeticiones, porLado, tipoMedida)`; `editarEjercicioPlantilla(id, series, repeticiones, porLado, tipoMedida)` — all consumed by Task 6/7/9/10/11.

- [ ] **Step 1: `lib/plantillas-admin.ts` — types**

Change:
```ts
import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export type EjercicioPlantilla = {
  id: string; // plantilla_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
};
```
to:
```ts
import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { TipoMedida } from "./repeticiones";

export type EjercicioPlantilla = {
  id: string; // plantilla_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  porLado: boolean;
  tipoMedida: TipoMedida;
};
```

- [ ] **Step 2: `lib/plantillas-admin.ts` — select/map**

Change `SELECT_PLANTILLA` from:
```ts
const SELECT_PLANTILLA =
  "id, nombre, plantilla_ejercicios(id, series, repeticiones, orden, ejercicio_id, ejercicios(nombre))";
```
to:
```ts
const SELECT_PLANTILLA =
  "id, nombre, plantilla_ejercicios(id, series, repeticiones, orden, por_lado, tipo_medida, ejercicio_id, ejercicios(nombre))";
```

Change the local `EjercicioRow` type from:
```ts
type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  ejercicio_id: string;
  ejercicios: { nombre: string } | { nombre: string }[] | null;
};
```
to:
```ts
type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  por_lado: boolean;
  tipo_medida: TipoMedida;
  ejercicio_id: string;
  ejercicios: { nombre: string } | { nombre: string }[] | null;
};
```

In `mapearFilaPlantilla`'s `.map((pe) => ...)`, add after `orden: pe.orden,`:
```ts
        orden: pe.orden,
        porLado: pe.por_lado,
        tipoMedida: pe.tipo_medida,
```

- [ ] **Step 3: `lib/plantillas-admin.ts` — `crearPlantillaDesdeEjercicios`**

Change the signature and insert from:
```ts
export async function crearPlantillaDesdeEjercicios(
  nombre: string,
  ejercicios: { ejercicioId: string; series: number; repeticiones: string }[],
): Promise<{ id: string } | { error: string }> {
```
to:
```ts
export async function crearPlantillaDesdeEjercicios(
  nombre: string,
  ejercicios: { ejercicioId: string; series: number; repeticiones: string; porLado: boolean; tipoMedida: TipoMedida }[],
): Promise<{ id: string } | { error: string }> {
```

Change the `filas` mapping from:
```ts
  const filas = ejercicios.map((e, i) => ({
    plantilla_id: plantilla.id,
    ejercicio_id: e.ejercicioId,
    series: e.series,
    repeticiones: e.repeticiones,
    orden: i + 1,
  }));
```
to:
```ts
  const filas = ejercicios.map((e, i) => ({
    plantilla_id: plantilla.id,
    ejercicio_id: e.ejercicioId,
    series: e.series,
    repeticiones: e.repeticiones,
    orden: i + 1,
    por_lado: e.porLado,
    tipo_medida: e.tipoMedida,
  }));
```

- [ ] **Step 4: `lib/plantillas-admin.ts` — `agregarEjercicioPlantilla`/`editarEjercicioPlantilla`**

Change:
```ts
export async function agregarEjercicioPlantilla(
  plantillaId: string,
  ejercicioId: string,
  series: number,
  repeticiones: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: existentes } = await supabaseAdmin
    .from("plantilla_ejercicios")
    .select("orden")
    .eq("plantilla_id", plantillaId)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").insert({
    plantilla_id: plantillaId,
    ejercicio_id: ejercicioId,
    series,
    repeticiones,
    orden: siguienteOrden,
  });
  if (error) return { error: "No se pudo agregar el ejercicio." };
  return { ok: true };
}
```
to:
```ts
export async function agregarEjercicioPlantilla(
  plantillaId: string,
  ejercicioId: string,
  series: number,
  repeticiones: string,
  porLado: boolean,
  tipoMedida: TipoMedida,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: existentes } = await supabaseAdmin
    .from("plantilla_ejercicios")
    .select("orden")
    .eq("plantilla_id", plantillaId)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").insert({
    plantilla_id: plantillaId,
    ejercicio_id: ejercicioId,
    series,
    repeticiones,
    orden: siguienteOrden,
    por_lado: porLado,
    tipo_medida: tipoMedida,
  });
  if (error) return { error: "No se pudo agregar el ejercicio." };
  return { ok: true };
}
```

Change:
```ts
export async function editarEjercicioPlantilla(
  id: string,
  series: number,
  repeticiones: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").update({ series, repeticiones }).eq("id", id);
  if (error) return { error: "No se pudo actualizar." };
  return { ok: true };
}
```
to:
```ts
export async function editarEjercicioPlantilla(
  id: string,
  series: number,
  repeticiones: string,
  porLado: boolean,
  tipoMedida: TipoMedida,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin
    .from("plantilla_ejercicios")
    .update({ series, repeticiones, por_lado: porLado, tipo_medida: tipoMedida })
    .eq("id", id);
  if (error) return { error: "No se pudo actualizar." };
  return { ok: true };
}
```

- [ ] **Step 5: `lib/plantillas-dia-admin.ts` — types, select/map, `crearPlantillaDiaDesdeBloques`**

Change:
```ts
import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export type EjercicioPlantillaDia = {
  id: string; // plantilla_dia_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
};
```
to:
```ts
import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { TipoMedida } from "./repeticiones";

export type EjercicioPlantillaDia = {
  id: string; // plantilla_dia_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  porLado: boolean;
  tipoMedida: TipoMedida;
};
```

Change `SELECT_PLANTILLA_DIA` from:
```ts
const SELECT_PLANTILLA_DIA =
  "id, nombre, plantilla_dia_bloques(id, nombre, orden, plantilla_dia_ejercicios(id, series, repeticiones, orden, ejercicio_id, ejercicios(nombre)))";
```
to:
```ts
const SELECT_PLANTILLA_DIA =
  "id, nombre, plantilla_dia_bloques(id, nombre, orden, plantilla_dia_ejercicios(id, series, repeticiones, orden, por_lado, tipo_medida, ejercicio_id, ejercicios(nombre)))";
```

Change the local `EjercicioRow` type from:
```ts
type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  ejercicio_id: string;
  ejercicios: { nombre: string } | { nombre: string }[] | null;
};
```
to:
```ts
type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  por_lado: boolean;
  tipo_medida: TipoMedida;
  ejercicio_id: string;
  ejercicios: { nombre: string } | { nombre: string }[] | null;
};
```

In `mapearFilaPlantillaDia`'s inner `.map((pe) => ...)`, add after `orden: pe.orden,`:
```ts
            orden: pe.orden,
            porLado: pe.por_lado,
            tipoMedida: pe.tipo_medida,
```

Change `crearPlantillaDiaDesdeBloques`'s signature from:
```ts
export async function crearPlantillaDiaDesdeBloques(
  nombre: string,
  bloques: { nombre: string; ejercicios: { ejercicioId: string; series: number; repeticiones: string }[] }[],
): Promise<{ id: string } | { error: string }> {
```
to:
```ts
export async function crearPlantillaDiaDesdeBloques(
  nombre: string,
  bloques: {
    nombre: string;
    ejercicios: { ejercicioId: string; series: number; repeticiones: string; porLado: boolean; tipoMedida: TipoMedida }[];
  }[],
): Promise<{ id: string } | { error: string }> {
```

Change the `filasEjercicios` mapping from:
```ts
  const filasEjercicios = bloquesConEjercicios.flatMap((b, i) => {
    const bloqueId = bloqueIdPorOrden.get(i + 1);
    return b.ejercicios.map((e, j) => ({
      plantilla_dia_bloque_id: bloqueId,
      ejercicio_id: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: j + 1,
    }));
  });
```
to:
```ts
  const filasEjercicios = bloquesConEjercicios.flatMap((b, i) => {
    const bloqueId = bloqueIdPorOrden.get(i + 1);
    return b.ejercicios.map((e, j) => ({
      plantilla_dia_bloque_id: bloqueId,
      ejercicio_id: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: j + 1,
      por_lado: e.porLado,
      tipo_medida: e.tipoMedida,
    }));
  });
```

- [ ] **Step 6: Type-check**

Run: `npx tsc --noEmit`
Expected: errors remain only in `app/admin/entrenamientos/actions.ts` and `app/admin/entrenamientos/plantillas/actions.ts` (fixed next, Task 6/7) plus UI not yet touched — no errors inside the two `lib/plantillas*.ts` files.

- [ ] **Step 7: Commit**

```bash
git add lib/plantillas-admin.ts lib/plantillas-dia-admin.ts
git commit -m "Agregar porLado/tipoMedida a plantillas de bloque y de dia"
```

---

### Task 6: `app/admin/entrenamientos/actions.ts` — parse and pass through

**Files:**
- Modify: `app/admin/entrenamientos/actions.ts`

**Interfaces:**
- Consumes: `EjercicioBorradorPayload` (Task 4, now requires `porLado`/`tipoMedida`), `TipoMedida` (Task 2), `crearPlantillaDesdeEjercicios`/`crearPlantillaDiaDesdeBloques` (Task 5, now require `porLado`/`tipoMedida` per ejercicio).
- Produces: `parsearBorrador` and `parsearEjerciciosPlantilla` now require (and validate) `porLado`/`tipoMedida` in the incoming JSON — consumed by Task 8's `serializarBorrador` on the client, which must send those keys.

- [ ] **Step 1: Import `TipoMedida` and the shared `parsearTipoMedida` validator**

Change:
```ts
import { repeticionesValidas, sanearRepeticiones, seriesCoincideConRepeticiones } from "@/lib/repeticiones";
```
to:
```ts
import {
  parsearTipoMedida,
  repeticionesValidas,
  sanearRepeticiones,
  seriesCoincideConRepeticiones,
  type TipoMedida,
} from "@/lib/repeticiones";
```
(`parsearTipoMedida` is defined once in `lib/repeticiones.ts`, Task 2 — do not redeclare it here or in Task 7's file.)

- [ ] **Step 2: `parsearBorrador` — read `porLado`/`tipoMedida`**

In the inner `for (const ejercicio of b.ejercicios)` loop, change:
```ts
      if (typeof ejercicio !== "object" || ejercicio === null) return null;
      const e = ejercicio as Record<string, unknown>;
      if (e.id !== null && typeof e.id !== "string") return null;
      if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
      const series = Number(e.series);
      const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
      if (!Number.isInteger(series) || series <= 0) return null;
      if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
      if (e.observaciones !== null && typeof e.observaciones !== "string") return null;

      ejercicios.push({
        id: (e.id as string | null) ?? null,
        ejercicioId: e.ejercicioId,
        series,
        repeticiones,
        observaciones: (e.observaciones as string | null) ?? null,
      });
```
to:
```ts
      if (typeof ejercicio !== "object" || ejercicio === null) return null;
      const e = ejercicio as Record<string, unknown>;
      if (e.id !== null && typeof e.id !== "string") return null;
      if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
      const series = Number(e.series);
      const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
      if (!Number.isInteger(series) || series <= 0) return null;
      if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
      if (e.observaciones !== null && typeof e.observaciones !== "string") return null;
      const tipoMedida = parsearTipoMedida(e.tipoMedida);
      if (!tipoMedida) return null;
      if (typeof e.porLado !== "boolean") return null;

      ejercicios.push({
        id: (e.id as string | null) ?? null,
        ejercicioId: e.ejercicioId,
        series,
        repeticiones,
        observaciones: (e.observaciones as string | null) ?? null,
        porLado: e.porLado,
        tipoMedida,
      });
```

- [ ] **Step 3: `parsearEjerciciosPlantilla` — same treatment**

Change:
```ts
function parsearEjerciciosPlantilla(
  crudo: string,
): { ejercicioId: string; series: number; repeticiones: string }[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  if (!Array.isArray(datos)) return null;

  const ejercicios: { ejercicioId: string; series: number; repeticiones: string }[] = [];
  for (const item of datos) {
    if (typeof item !== "object" || item === null) return null;
    const e = item as Record<string, unknown>;
    if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
    const series = Number(e.series);
    const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
    if (!Number.isInteger(series) || series <= 0) return null;
    if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
    ejercicios.push({ ejercicioId: e.ejercicioId, series, repeticiones });
  }
  return ejercicios;
}
```
to:
```ts
function parsearEjerciciosPlantilla(
  crudo: string,
): { ejercicioId: string; series: number; repeticiones: string; porLado: boolean; tipoMedida: TipoMedida }[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  if (!Array.isArray(datos)) return null;

  const ejercicios: { ejercicioId: string; series: number; repeticiones: string; porLado: boolean; tipoMedida: TipoMedida }[] =
    [];
  for (const item of datos) {
    if (typeof item !== "object" || item === null) return null;
    const e = item as Record<string, unknown>;
    if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
    const series = Number(e.series);
    const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
    if (!Number.isInteger(series) || series <= 0) return null;
    if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
    const tipoMedida = parsearTipoMedida(e.tipoMedida);
    if (!tipoMedida) return null;
    if (typeof e.porLado !== "boolean") return null;
    ejercicios.push({ ejercicioId: e.ejercicioId, series, repeticiones, porLado: e.porLado, tipoMedida });
  }
  return ejercicios;
}
```

- [ ] **Step 4: `crearPlantillaDiaDesdeDiaAction` — carry the fields through its own mapping**

Change:
```ts
  const resultado = await crearPlantillaDiaDesdeBloques(
    nombre,
    bloques.map((b) => ({
      nombre: b.nombre,
      ejercicios: b.ejercicios.map((e) => ({
        ejercicioId: e.ejercicioId,
        series: e.series,
        repeticiones: e.repeticiones,
      })),
    })),
  );
```
to:
```ts
  const resultado = await crearPlantillaDiaDesdeBloques(
    nombre,
    bloques.map((b) => ({
      nombre: b.nombre,
      ejercicios: b.ejercicios.map((e) => ({
        ejercicioId: e.ejercicioId,
        series: e.series,
        repeticiones: e.repeticiones,
        porLado: e.porLado,
        tipoMedida: e.tipoMedida,
      })),
    })),
  );
```

(`crearPlantillaDesdeBloqueAction` needs no change beyond Step 3 — it already forwards the full parsed objects from `parsearEjerciciosPlantilla` straight into `crearPlantillaDesdeEjercicios(nombre, ejercicios)`.)

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: errors remain only in `app/admin/entrenamientos/plantillas/actions.ts` (Task 7) and client components not yet touched (Tasks 8-13).

- [ ] **Step 6: Commit**

```bash
git add app/admin/entrenamientos/actions.ts
git commit -m "Parsear y propagar porLado/tipoMedida en las acciones del constructor"
```

---

### Task 7: `app/admin/entrenamientos/plantillas/actions.ts` — plantilla-ejercicio actions

**Files:**
- Modify: `app/admin/entrenamientos/plantillas/actions.ts`

**Interfaces:**
- Consumes: `agregarEjercicioPlantilla`/`editarEjercicioPlantilla` (Task 5, new required params), `TipoMedida`/`parsearTipoMedida` (Task 2).
- Produces: `agregarEjercicioPlantillaAction(_state, formData)` now reads `formData.get("porLado")`/`formData.get("tipoMedida")`; `editarEjercicioPlantillaAction(id, series, repeticiones, porLado, tipoMedida)` — consumed by Task 10 (`GestionPlantillas.tsx`).

- [ ] **Step 1: Import `TipoMedida` and the shared `parsearTipoMedida` validator**

Change:
```ts
import { repeticionesValidas, sanearRepeticiones, seriesCoincideConRepeticiones } from "@/lib/repeticiones";
```
to:
```ts
import {
  parsearTipoMedida,
  repeticionesValidas,
  sanearRepeticiones,
  seriesCoincideConRepeticiones,
  type TipoMedida,
} from "@/lib/repeticiones";
```
(same shared helper Task 6 imports — defined once in `lib/repeticiones.ts`, Task 2. Do not redeclare it here.)

- [ ] **Step 2: `agregarEjercicioPlantillaAction` — read the new fields from `FormData`**

Change:
```ts
export async function agregarEjercicioPlantillaAction(
  _state: AccionState,
  formData: FormData,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const plantillaId = String(formData.get("plantillaId") ?? "");
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = sanearRepeticiones(String(formData.get("repeticiones") ?? ""));

  if (!plantillaId || !ejercicioId) return { ok: false, error: "Faltan datos." };
  if (!(series > 0) || !repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) {
    return { ok: false, error: "Revisá las series y las repeticiones." };
  }

  const resultado = await agregarEjercicioPlantilla(plantillaId, ejercicioId, series, repeticiones);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}
```
to:
```ts
export async function agregarEjercicioPlantillaAction(
  _state: AccionState,
  formData: FormData,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const plantillaId = String(formData.get("plantillaId") ?? "");
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = sanearRepeticiones(String(formData.get("repeticiones") ?? ""));
  const porLado = formData.get("porLado") === "1";
  const tipoMedida = parsearTipoMedida(formData.get("tipoMedida"));

  if (!plantillaId || !ejercicioId) return { ok: false, error: "Faltan datos." };
  if (!(series > 0) || !repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) {
    return { ok: false, error: "Revisá las series y las repeticiones." };
  }
  if (!tipoMedida) return { ok: false, error: "Tipo de medida inválido." };

  const resultado = await agregarEjercicioPlantilla(plantillaId, ejercicioId, series, repeticiones, porLado, tipoMedida);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}
```

- [ ] **Step 3: `editarEjercicioPlantillaAction` — accept the new params directly**

Change:
```ts
export async function editarEjercicioPlantillaAction(
  id: string,
  series: number,
  repeticiones: string,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const repeticionesLimpias = sanearRepeticiones(repeticiones);
  if (!(series > 0) || !repeticionesValidas(repeticionesLimpias) || !seriesCoincideConRepeticiones(series, repeticionesLimpias)) {
    return { ok: false, error: "Revisá las series y las repeticiones." };
  }

  const resultado = await editarEjercicioPlantilla(id, series, repeticionesLimpias);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}
```
to:
```ts
export async function editarEjercicioPlantillaAction(
  id: string,
  series: number,
  repeticiones: string,
  porLado: boolean,
  tipoMedida: TipoMedida,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const repeticionesLimpias = sanearRepeticiones(repeticiones);
  if (!(series > 0) || !repeticionesValidas(repeticionesLimpias) || !seriesCoincideConRepeticiones(series, repeticionesLimpias)) {
    return { ok: false, error: "Revisá las series y las repeticiones." };
  }

  const resultado = await editarEjercicioPlantilla(id, series, repeticionesLimpias, porLado, tipoMedida);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: errors remain only in the client components not yet touched (Tasks 8-13).

- [ ] **Step 5: Commit**

```bash
git add app/admin/entrenamientos/plantillas/actions.ts
git commit -m "Aceptar porLado/tipoMedida en las acciones de ejercicios de plantilla"
```

---

### Task 8: `app/admin/entrenamientos/constructor/tipos.ts` — borrador types and defaults

**Files:**
- Modify: `app/admin/entrenamientos/constructor/tipos.ts`

**Interfaces:**
- Consumes: `TipoMedida` (Task 2), `BloquePlanificado` (Task 3, now nests `EjercicioPlanificado` with `porLado`/`tipoMedida`).
- Produces: `EjercicioBorrador.porLado: boolean`, `EjercicioBorrador.tipoMedida: TipoMedida`; `POR_LADO_POR_DEFECTO = false`, `TIPO_MEDIDA_POR_DEFECTO: TipoMedida = "repeticiones"`; `bloquesDesdePlan`/`serializarBorrador` carry the two fields — consumed by Task 9 (`TarjetaEjercicio.tsx`) and Task 10 (`ConstructorRutina.tsx`).

- [ ] **Step 1: Import `TipoMedida` and extend `EjercicioBorrador`**

Change:
```ts
import type { BloquePlanificado, MediaEjercicio } from "@/lib/rutinas";
import { nombreParaBloqueNuevo as nombreParaBloqueNuevoFijo } from "@/lib/bloque-nombres";
```
to:
```ts
import type { BloquePlanificado, MediaEjercicio } from "@/lib/rutinas";
import { nombreParaBloqueNuevo as nombreParaBloqueNuevoFijo } from "@/lib/bloque-nombres";
import type { TipoMedida } from "@/lib/repeticiones";
```

Change:
```ts
export type EjercicioBorrador = {
  id: string | null;
  clave: string;
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
};
```
to:
```ts
export type EjercicioBorrador = {
  id: string | null;
  clave: string;
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
};
```

- [ ] **Step 2: Defaults**

Change:
```ts
export const SERIES_POR_DEFECTO = 4;
export const REPETICIONES_POR_DEFECTO = "10";
```
to:
```ts
export const SERIES_POR_DEFECTO = 4;
export const REPETICIONES_POR_DEFECTO = "10";
export const POR_LADO_POR_DEFECTO = false;
export const TIPO_MEDIDA_POR_DEFECTO: TipoMedida = "repeticiones";
```

- [ ] **Step 3: `bloquesDesdePlan` and `serializarBorrador`**

In `bloquesDesdePlan`'s inner `.map((e) => ...)`, change:
```ts
        .map((e) => ({
          id: e.id,
          clave: e.id,
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: e.observaciones,
        })),
```
to:
```ts
        .map((e) => ({
          id: e.id,
          clave: e.id,
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: e.observaciones,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
        })),
```

In `serializarBorrador`'s inner `.map((e) => ...)`, change:
```ts
    ejercicios: b.ejercicios.map((e) => ({
      id: e.id,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
    })),
```
to:
```ts
    ejercicios: b.ejercicios.map((e) => ({
      id: e.id,
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
    })),
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: errors remain only in `TarjetaEjercicio.tsx`/`ConstructorRutina.tsx` (Tasks 9-10, not yet touched) and later-task files.

- [ ] **Step 5: Commit**

```bash
git add app/admin/entrenamientos/constructor/tipos.ts
git commit -m "Agregar porLado/tipoMedida al borrador del constructor"
```

---

### Task 9: `TarjetaEjercicio.tsx` — toggles and badge format

**Files:**
- Modify: `app/admin/entrenamientos/constructor/TarjetaEjercicio.tsx`

**Interfaces:**
- Consumes: `EjercicioBorrador` (Task 8), `formatearRepeticiones`/`sufijoMedida`/`TipoMedida` (Task 2).
- Produces: `TarjetaEjercicio`'s `onCambiar` now can be called with `{ porLado }` or `{ tipoMedida }` partial updates — already supported by the existing `onCambiar?: (cambios: Partial<EjercicioBorrador>) => void` signature, no change needed there.

- [ ] **Step 1: Import `sufijoMedida`/`TipoMedida`, and the two new icons**

Change the existing `lucide-react` import line:
```ts
import { CircleHelp, GripVertical, Minus, Plus, Rows3, StickyNote, Trash2, X } from "lucide-react";
```
to:
```ts
import { CircleHelp, GripVertical, Minus, Plus, Repeat2, Rows3, StickyNote, Timer, Trash2, X } from "lucide-react";
```

Change the existing `@/lib/repeticiones` import line:
```ts
import { arregloARepeticiones, formatearRepeticiones, valoresPorSerie } from "@/lib/repeticiones";
```
to:
```ts
import { arregloARepeticiones, formatearRepeticiones, sufijoMedida, valoresPorSerie, type TipoMedida } from "@/lib/repeticiones";
```

Do not add a second `lucide-react` import line — both icons belong in the single existing one.

- [ ] **Step 2: Badges (flotante + `BadgeRepeticiones`) pass the new options**

Change:
```ts
          {flotante ? (
            <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-xs text-ink">
              {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones)}
            </span>
          ) : (
            <BadgeRepeticiones
              nombreEjercicio={ejercicio.nombre}
              series={ejercicio.series}
              repeticiones={ejercicio.repeticiones}
              onAbrir={() => setSeriesAbierta(true)}
            />
          )}
```
to:
```ts
          {flotante ? (
            <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-xs text-ink">
              {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones, {
                porLado: ejercicio.porLado,
                tipoMedida: ejercicio.tipoMedida,
              })}
            </span>
          ) : (
            <BadgeRepeticiones
              nombreEjercicio={ejercicio.nombre}
              series={ejercicio.series}
              repeticiones={ejercicio.repeticiones}
              porLado={ejercicio.porLado}
              tipoMedida={ejercicio.tipoMedida}
              onAbrir={() => setSeriesAbierta(true)}
            />
          )}
```

Change `BadgeRepeticiones`'s props and body from:
```ts
function BadgeRepeticiones({
  nombreEjercicio,
  series,
  repeticiones,
  onAbrir,
}: {
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  onAbrir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-label={`Editar series y repeticiones de ${nombreEjercicio}`}
      className="flex shrink-0 items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs text-ink transition-colors hover:text-blue-light"
    >
      {formatearRepeticiones(series, repeticiones)}
      <Rows3 className="h-3 w-3" />
    </button>
  );
}
```
to:
```ts
function BadgeRepeticiones({
  nombreEjercicio,
  series,
  repeticiones,
  porLado,
  tipoMedida,
  onAbrir,
}: {
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  porLado: boolean;
  tipoMedida: TipoMedida;
  onAbrir: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-label={`Editar series y repeticiones de ${nombreEjercicio}`}
      className="flex shrink-0 items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs text-ink transition-colors hover:text-blue-light"
    >
      {formatearRepeticiones(series, repeticiones, { porLado, tipoMedida })}
      <Rows3 className="h-3 w-3" />
    </button>
  );
}
```

- [ ] **Step 3: `ModalRepeticiones` — two toggles + per-serie suffix**

Change the component's props and opening body from:
```ts
function ModalRepeticiones({
  abierto,
  nombreEjercicio,
  series,
  repeticiones,
  onCerrar,
  onCambiar,
}: {
  abierto: boolean;
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  onCerrar: () => void;
  onCambiar: (series: number, repeticiones: string) => void;
}) {
  const valores = valoresPorSerie(series, repeticiones);
```
to:
```ts
function ModalRepeticiones({
  abierto,
  nombreEjercicio,
  series,
  repeticiones,
  porLado,
  tipoMedida,
  onCerrar,
  onCambiar,
  onCambiarMedida,
}: {
  abierto: boolean;
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  porLado: boolean;
  tipoMedida: TipoMedida;
  onCerrar: () => void;
  onCambiar: (series: number, repeticiones: string) => void;
  onCambiarMedida: (cambios: { porLado?: boolean; tipoMedida?: TipoMedida }) => void;
}) {
  const valores = valoresPorSerie(series, repeticiones);
  const sufijo = sufijoMedida({ porLado, tipoMedida });
```

Change the per-serie rows from:
```tsx
            <div className="scroll-blue flex max-h-[45vh] flex-col gap-2 overflow-y-auto">
              {valores.map((valor, indice) => (
                <div key={indice} className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted">Serie {indice + 1}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={valor}
                    aria-label={`Serie ${indice + 1} de ${nombreEjercicio}`}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      cambiarValor(indice, Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
                    }}
                    className="hover-field w-16 rounded-md bg-surface px-2 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
                  />
                </div>
              ))}
            </div>
```
to:
```tsx
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCambiarMedida({ porLado: !porLado })}
                aria-pressed={porLado}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  porLado ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <Repeat2 className="h-3.5 w-3.5" />
                Por lado
              </button>
              <button
                type="button"
                onClick={() => onCambiarMedida({ tipoMedida: tipoMedida === "tiempo" ? "repeticiones" : "tiempo" })}
                aria-pressed={tipoMedida === "tiempo"}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-bold transition-colors ${
                  tipoMedida === "tiempo" ? "bg-blue text-ink" : "bg-surface text-muted hover:text-blue-light"
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                Por tiempo
              </button>
            </div>

            <div className="scroll-blue flex max-h-[45vh] flex-col gap-2 overflow-y-auto">
              {valores.map((valor, indice) => (
                <div key={indice} className="flex items-center justify-between gap-3">
                  <span className="text-sm text-muted">Serie {indice + 1}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      value={valor}
                      aria-label={`Serie ${indice + 1} de ${nombreEjercicio}`}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        cambiarValor(indice, Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
                      }}
                      className="hover-field w-16 rounded-md bg-surface px-2 py-1.5 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
                    />
                    {sufijo && <span className="w-8 shrink-0 text-xs text-muted">{sufijo}</span>}
                  </div>
                </div>
              ))}
            </div>
```

- [ ] **Step 4: `TarjetaEjercicio` — render `ModalRepeticiones` with the new props**

Change:
```tsx
      {!flotante && (
        <ModalRepeticiones
          abierto={seriesAbierta}
          nombreEjercicio={ejercicio.nombre}
          series={ejercicio.series}
          repeticiones={ejercicio.repeticiones}
          onCerrar={() => setSeriesAbierta(false)}
          onCambiar={(series, repeticiones) => onCambiar?.({ series, repeticiones })}
        />
      )}
```
to:
```tsx
      {!flotante && (
        <ModalRepeticiones
          abierto={seriesAbierta}
          nombreEjercicio={ejercicio.nombre}
          series={ejercicio.series}
          repeticiones={ejercicio.repeticiones}
          porLado={ejercicio.porLado}
          tipoMedida={ejercicio.tipoMedida}
          onCerrar={() => setSeriesAbierta(false)}
          onCambiar={(series, repeticiones) => onCambiar?.({ series, repeticiones })}
          onCambiarMedida={(cambios) => onCambiar?.(cambios)}
        />
      )}
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: errors remain only in `ConstructorRutina.tsx` (Task 10, which passes `EjercicioBorrador` objects still missing `porLado`/`tipoMedida` at the construction sites — fixed next) and later-task files.

- [ ] **Step 6: Commit**

```bash
git add app/admin/entrenamientos/constructor/TarjetaEjercicio.tsx
git commit -m "Agregar toggles Por lado/Por tiempo a la tarjeta de ejercicio del constructor"
```

---

### Task 10: `ConstructorRutina.tsx` — defaults and plantilla wiring

**Files:**
- Modify: `app/admin/entrenamientos/constructor/ConstructorRutina.tsx`

**Interfaces:**
- Consumes: `POR_LADO_POR_DEFECTO`, `TIPO_MEDIDA_POR_DEFECTO` (Task 8), `EjercicioPlantilla`/`EjercicioPlantillaDia` with `porLado`/`tipoMedida` (Task 5).

- [ ] **Step 1: Import the new defaults**

Change:
```ts
import {
  bloquesDesdePlan,
  mismoContenido,
  nombreParaBloqueNuevo,
  nuevaClave,
  REPETICIONES_POR_DEFECTO,
  SERIES_POR_DEFECTO,
  serializarBorrador,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioBorrador,
} from "./tipos";
```
to:
```ts
import {
  bloquesDesdePlan,
  mismoContenido,
  nombreParaBloqueNuevo,
  nuevaClave,
  POR_LADO_POR_DEFECTO,
  REPETICIONES_POR_DEFECTO,
  SERIES_POR_DEFECTO,
  serializarBorrador,
  TIPO_MEDIDA_POR_DEFECTO,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioBorrador,
} from "./tipos";
```

- [ ] **Step 2: `aplicarPlantilla` — carry the flags from the template**

Change:
```ts
  function aplicarPlantilla(plantilla: Plantilla) {
    setBorrador((prev) => [
      ...prev,
      {
        id: null,
        clave: nuevaClave("bloque"),
        nombre: plantilla.nombre,
        ejercicios: plantilla.ejercicios.map((e) => ({
          id: null,
          clave: nuevaClave("ej"),
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: null,
        })),
      },
    ]);
  }
```
to:
```ts
  function aplicarPlantilla(plantilla: Plantilla) {
    setBorrador((prev) => [
      ...prev,
      {
        id: null,
        clave: nuevaClave("bloque"),
        nombre: plantilla.nombre,
        ejercicios: plantilla.ejercicios.map((e) => ({
          id: null,
          clave: nuevaClave("ej"),
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: null,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
        })),
      },
    ]);
  }
```

- [ ] **Step 3: `aplicarPlantillaDia` — same treatment**

Change:
```ts
  function aplicarPlantillaDia(plantilla: PlantillaDia) {
    setBorrador((prev) => [
      ...prev,
      ...plantilla.bloques.map((b) => ({
        id: null,
        clave: nuevaClave("bloque"),
        nombre: b.nombre,
        ejercicios: b.ejercicios.map((e) => ({
          id: null,
          clave: nuevaClave("ej"),
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: null,
        })),
      })),
    ]);
  }
```
to:
```ts
  function aplicarPlantillaDia(plantilla: PlantillaDia) {
    setBorrador((prev) => [
      ...prev,
      ...plantilla.bloques.map((b) => ({
        id: null,
        clave: nuevaClave("bloque"),
        nombre: b.nombre,
        ejercicios: b.ejercicios.map((e) => ({
          id: null,
          clave: nuevaClave("ej"),
          ejercicioId: e.ejercicioId,
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          observaciones: null,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
        })),
      })),
    ]);
  }
```

- [ ] **Step 4: `nuevoDesdeCatalogo` — defaults for a brand-new exercise**

Change:
```ts
  function nuevoDesdeCatalogo(ejercicio: Ejercicio): EjercicioBorrador {
    return {
      id: null,
      clave: nuevaClave("ej"),
      ejercicioId: ejercicio.id,
      nombre: ejercicio.nombre,
      series: SERIES_POR_DEFECTO,
      repeticiones: REPETICIONES_POR_DEFECTO,
      observaciones: null,
    };
  }
```
to:
```ts
  function nuevoDesdeCatalogo(ejercicio: Ejercicio): EjercicioBorrador {
    return {
      id: null,
      clave: nuevaClave("ej"),
      ejercicioId: ejercicio.id,
      nombre: ejercicio.nombre,
      series: SERIES_POR_DEFECTO,
      repeticiones: REPETICIONES_POR_DEFECTO,
      observaciones: null,
      porLado: POR_LADO_POR_DEFECTO,
      tipoMedida: TIPO_MEDIDA_POR_DEFECTO,
    };
  }
```

- [ ] **Step 5: `BotonGuardarPlantilla` — send the flags when saving a block as a template**

Change:
```ts
    formData.set(
      "ejercicios",
      JSON.stringify(
        ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, series: e.series, repeticiones: e.repeticiones })),
      ),
    );
```
to:
```ts
    formData.set(
      "ejercicios",
      JSON.stringify(
        ejercicios.map((e) => ({
          ejercicioId: e.ejercicioId,
          series: e.series,
          repeticiones: e.repeticiones,
          porLado: e.porLado,
          tipoMedida: e.tipoMedida,
        })),
      ),
    );
```

(`BotonGuardarDiaComoPlantilla` needs no change — it already sends `JSON.stringify(serializarBorrador(bloques))`, and `serializarBorrador` was updated in Task 8 to include both fields.)

- [ ] **Step 6: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors left in the admin constructor tree (`tipos.ts`, `TarjetaEjercicio.tsx`, `ConstructorRutina.tsx`). Remaining errors, if any, are in `GestionPlantillas.tsx`/`GestionPlantillasDia.tsx` (Task 11) and the student-facing files (Tasks 12-13).

- [ ] **Step 7: Commit**

```bash
git add app/admin/entrenamientos/constructor/ConstructorRutina.tsx
git commit -m "Propagar porLado/tipoMedida al aplicar plantillas y crear ejercicios nuevos"
```

---

### Task 11: `GestionPlantillas.tsx` and `GestionPlantillasDia.tsx` — plantilla admin UI

**Files:**
- Modify: `app/admin/entrenamientos/plantillas/GestionPlantillas.tsx`
- Modify: `app/admin/entrenamientos/plantillas/GestionPlantillasDia.tsx`

**Interfaces:**
- Consumes: `agregarEjercicioPlantillaAction`/`editarEjercicioPlantillaAction` (Task 7, new signature), `formatearRepeticiones`/`sufijoMedida`/`TipoMedida` (Task 2), `EjercicioPlantilla` with `porLado`/`tipoMedida` (Task 5).

- [ ] **Step 1: `GestionPlantillas.tsx` — imports and local state for add/edit forms**

Change:
```tsx
import { formatearRepeticiones, sanearRepeticiones } from "@/lib/repeticiones";
```
to:
```tsx
import { formatearRepeticiones, sanearRepeticiones, type TipoMedida } from "@/lib/repeticiones";
```

Inside `FilaPlantilla`, change the add-form state:
```tsx
  const [agregando, setAgregando] = useState(false);
  const [ejercicioId, setEjercicioId] = useState("");
  const [series, setSeries] = useState("4");
  const [repeticiones, setRepeticiones] = useState("10");

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editSeries, setEditSeries] = useState("");
  const [editRepeticiones, setEditRepeticiones] = useState("");
```
to:
```tsx
  const [agregando, setAgregando] = useState(false);
  const [ejercicioId, setEjercicioId] = useState("");
  const [series, setSeries] = useState("4");
  const [repeticiones, setRepeticiones] = useState("10");
  const [porLado, setPorLado] = useState(false);
  const [tipoMedida, setTipoMedida] = useState<TipoMedida>("repeticiones");

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editSeries, setEditSeries] = useState("");
  const [editRepeticiones, setEditRepeticiones] = useState("");
  const [editPorLado, setEditPorLado] = useState(false);
  const [editTipoMedida, setEditTipoMedida] = useState<TipoMedida>("repeticiones");
```

- [ ] **Step 2: `empezarEdicionEjercicio`/`guardarEdicionEjercicio`/`agregarEjercicio` — read/write the new state**

Change:
```tsx
  function empezarEdicionEjercicio(ej: EjercicioPlantilla) {
    setEditandoId(ej.id);
    setEditSeries(String(ej.series));
    setEditRepeticiones(String(ej.repeticiones));
    setError(null);
  }

  function guardarEdicionEjercicio(plantillaEjercicioId: string) {
    const s = Number(editSeries);
    startTransition(async () => {
      const res = await editarEjercicioPlantillaAction(plantillaEjercicioId, s, editRepeticiones);
      if (res?.ok) {
        setEditandoId(null);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo actualizar.");
      }
    });
  }
```
to:
```tsx
  function empezarEdicionEjercicio(ej: EjercicioPlantilla) {
    setEditandoId(ej.id);
    setEditSeries(String(ej.series));
    setEditRepeticiones(String(ej.repeticiones));
    setEditPorLado(ej.porLado);
    setEditTipoMedida(ej.tipoMedida);
    setError(null);
  }

  function guardarEdicionEjercicio(plantillaEjercicioId: string) {
    const s = Number(editSeries);
    startTransition(async () => {
      const res = await editarEjercicioPlantillaAction(
        plantillaEjercicioId,
        s,
        editRepeticiones,
        editPorLado,
        editTipoMedida,
      );
      if (res?.ok) {
        setEditandoId(null);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo actualizar.");
      }
    });
  }
```

Change:
```tsx
  function agregarEjercicio() {
    if (!ejercicioId) {
      setError("Elegí un ejercicio.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("plantillaId", plantilla.id);
    formData.set("ejercicioId", ejercicioId);
    formData.set("series", series);
    formData.set("repeticiones", repeticiones);

    startTransition(async () => {
      const res = await agregarEjercicioPlantillaAction(undefined, formData);
      if (res?.ok) {
        setEjercicioId("");
        setAgregando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo agregar.");
      }
    });
  }
```
to:
```tsx
  function agregarEjercicio() {
    if (!ejercicioId) {
      setError("Elegí un ejercicio.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("plantillaId", plantilla.id);
    formData.set("ejercicioId", ejercicioId);
    formData.set("series", series);
    formData.set("repeticiones", repeticiones);
    formData.set("porLado", porLado ? "1" : "0");
    formData.set("tipoMedida", tipoMedida);

    startTransition(async () => {
      const res = await agregarEjercicioPlantillaAction(undefined, formData);
      if (res?.ok) {
        setEjercicioId("");
        setPorLado(false);
        setTipoMedida("repeticiones");
        setAgregando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo agregar.");
      }
    });
  }
```

- [ ] **Step 3: Add the two toggle checkboxes to both the edit and add forms, and update the display line**

In the edit form (inside `editandoId === ej.id ? (...)`), change the `<div className="flex gap-2">` block that holds Series/Repeticiones inputs — add right after that `</div>` and before the Guardar/Cancelar buttons `<div className="flex gap-2">`:
```tsx
                <div className="flex gap-2 text-xs">
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                    <input type="checkbox" checked={editPorLado} onChange={(e) => setEditPorLado(e.target.checked)} />
                    Por lado
                  </label>
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                    <input
                      type="checkbox"
                      checked={editTipoMedida === "tiempo"}
                      onChange={(e) => setEditTipoMedida(e.target.checked ? "tiempo" : "repeticiones")}
                    />
                    Por tiempo
                  </label>
                </div>
```

Do the same in the add form (inside `agregando ? (...)`), inserting an identical block (using `porLado`/`setPorLado` and `tipoMedida`/`setTipoMedida` instead of the `edit*` variants) right after its Series/Repeticiones `<div className="flex gap-2">` and before the Agregar/Cancelar buttons.

Change the read-only display line:
```tsx
                <span className="text-ink">
                  {ej.nombre} <span className="text-muted">({formatearRepeticiones(ej.series, ej.repeticiones)})</span>
                </span>
```
to:
```tsx
                <span className="text-ink">
                  {ej.nombre}{" "}
                  <span className="text-muted">
                    ({formatearRepeticiones(ej.series, ej.repeticiones, { porLado: ej.porLado, tipoMedida: ej.tipoMedida })})
                  </span>
                </span>
```

- [ ] **Step 4: `GestionPlantillasDia.tsx` — display-only update**

Change:
```tsx
import { formatearRepeticiones } from "@/lib/repeticiones";
```
to: (no change needed to the import itself — `formatearRepeticiones` keeps the same name).

Change:
```tsx
                  <li key={ej.id}>
                    {ej.nombre} <span className="text-muted">({formatearRepeticiones(ej.series, ej.repeticiones)})</span>
                  </li>
```
to:
```tsx
                  <li key={ej.id}>
                    {ej.nombre}{" "}
                    <span className="text-muted">
                      ({formatearRepeticiones(ej.series, ej.repeticiones, { porLado: ej.porLado, tipoMedida: ej.tipoMedida })})
                    </span>
                  </li>
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors left anywhere under `app/admin/`. Remaining errors, if any, are confined to `app/entrenamientos/` (Tasks 12-13).

- [ ] **Step 6: Commit**

```bash
git add app/admin/entrenamientos/plantillas/GestionPlantillas.tsx app/admin/entrenamientos/plantillas/GestionPlantillasDia.tsx
git commit -m "Agregar toggles Por lado/Por tiempo a la gestion de plantillas"
```

---

### Task 12: `RegistrarEntrenamiento.tsx` + `app/entrenamientos/actions.ts` — alumno logging and save

**Files:**
- Modify: `app/entrenamientos/RegistrarEntrenamiento.tsx`
- Modify: `app/entrenamientos/actions.ts`

**Interfaces:**
- Consumes: `EjercicioPlanificado` with `porLado`/`tipoMedida` (Task 3), `formatearRepeticiones` (Task 2).
- Produces: `guardarSesionAction` inserts `sesion_ejercicios.por_lado`/`.tipo_medida` — this is the write side of the "denormalize at save time" rule from Global Constraints, consumed by Task 3's read side (already built) and Task 13's display.

- [ ] **Step 1: `RegistrarEntrenamiento.tsx` — hidden fields carrying the plan's flags**

Change:
```tsx
                    <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
```
to:
```tsx
                    <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
                    <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
                    <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
```

- [ ] **Step 2: `RegistrarEntrenamiento.tsx` — objetivo line, column header, aria-labels**

Change:
```tsx
                      <span className="flex items-center gap-1.5 px-1 text-xs font-normal uppercase tracking-wide text-muted">
                        <span className="text-yellow-400">
                          Objetivo: {formatearRepeticiones(ej.series, ej.repeticiones)}
                        </span>
```
to:
```tsx
                      <span className="flex items-center gap-1.5 px-1 text-xs font-normal uppercase tracking-wide text-muted">
                        <span className="text-yellow-400">
                          Objetivo:{" "}
                          {formatearRepeticiones(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                          })}
                        </span>
```

Change the column header (currently):
```tsx
                        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                          Reps
                        </span>
```
to:
```tsx
                        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                          {ej.tipoMedida === "tiempo" ? "Seg" : "Reps"}
                        </span>
```

Change the reps input's `aria-label` (currently):
```tsx
                                aria-label={`Repeticiones, serie ${numeroSerie} de ${ej.nombre}`}
```
to:
```tsx
                                aria-label={`${ej.tipoMedida === "tiempo" ? "Segundos" : "Repeticiones"}, serie ${numeroSerie} de ${ej.nombre}`}
```

- [ ] **Step 3: `app/entrenamientos/actions.ts` — parse the two new hidden fields**

Change:
```ts
type SerieForm = { numeroSerie: number; peso: number; repeticiones: number };
```
to:
```ts
import type { TipoMedida } from "@/lib/repeticiones";

type SerieForm = { numeroSerie: number; peso: number; repeticiones: number };
```
(place the new `import` with the other imports at the top of the file, not literally next to the type — add it alongside the existing `import { hoyArgentina, numeroSemanaActiva } from "@/lib/fecha";` line.)

Change the field-parsing loop's declarations:
```ts
  const ejercicioIds = new Map<string, string>();
  const seriesPorEjercicio = new Map<string, SerieForm[]>();
  const rpePorEjercicio = new Map<string, number>();
  const comentarioPorEjercicio = new Map<string, string>();
```
to:
```ts
  const ejercicioIds = new Map<string, string>();
  const seriesPorEjercicio = new Map<string, SerieForm[]>();
  const rpePorEjercicio = new Map<string, number>();
  const comentarioPorEjercicio = new Map<string, string>();
  const porLadoPorEjercicio = new Map<string, boolean>();
  const tipoMedidaPorEjercicio = new Map<string, TipoMedida>();
```

Change the `for (const [key, value] of formData.entries())` loop — add two new branches right after the `matchEjercicio` branch:
```ts
    const matchEjercicio = key.match(/^ejercicio-(.+)$/);
    if (matchEjercicio) {
      ejercicioIds.set(matchEjercicio[1], String(value));
      continue;
    }
```
to:
```ts
    const matchEjercicio = key.match(/^ejercicio-(.+)$/);
    if (matchEjercicio) {
      ejercicioIds.set(matchEjercicio[1], String(value));
      continue;
    }

    const matchPorLado = key.match(/^porLado-(.+)$/);
    if (matchPorLado) {
      porLadoPorEjercicio.set(matchPorLado[1], String(value) === "1");
      continue;
    }

    const matchTipoMedida = key.match(/^tipoMedida-(.+)$/);
    if (matchTipoMedida) {
      tipoMedidaPorEjercicio.set(matchTipoMedida[1], String(value) === "tiempo" ? "tiempo" : "repeticiones");
      continue;
    }
```

Change the `ejercicios` array construction:
```ts
  const ejercicios = Array.from(seriesPorEjercicio.entries())
    .map(([rutinaEjercicioId, series]) => ({
      rutinaEjercicioId,
      ejercicioId: ejercicioIds.get(rutinaEjercicioId),
      // Solo se guardan las series que el alumno realmente cargó: dejar un
      // peso o una serie entera en blanco ya no bloquea terminar el
      // entrenamiento, simplemente esa serie no se registra. `repeticiones`
      // filtra en > 0 porque así lo exige el check de sesion_series en la
      // base (`peso` sí admite 0).
      series: series.filter((s) => s.repeticiones > 0).sort((a, b) => a.numeroSerie - b.numeroSerie),
      rpe: rpePorEjercicio.get(rutinaEjercicioId) ?? null,
      comentario: comentarioPorEjercicio.get(rutinaEjercicioId) || null,
    }))
    .filter((e) => e.ejercicioId);
```
to:
```ts
  const ejercicios = Array.from(seriesPorEjercicio.entries())
    .map(([rutinaEjercicioId, series]) => ({
      rutinaEjercicioId,
      ejercicioId: ejercicioIds.get(rutinaEjercicioId),
      // Solo se guardan las series que el alumno realmente cargó: dejar un
      // peso o una serie entera en blanco ya no bloquea terminar el
      // entrenamiento, simplemente esa serie no se registra. `repeticiones`
      // filtra en > 0 porque así lo exige el check de sesion_series en la
      // base (`peso` sí admite 0).
      series: series.filter((s) => s.repeticiones > 0).sort((a, b) => a.numeroSerie - b.numeroSerie),
      rpe: rpePorEjercicio.get(rutinaEjercicioId) ?? null,
      comentario: comentarioPorEjercicio.get(rutinaEjercicioId) || null,
      // Copiado del plan al momento de guardar, no re-leído después: ver
      // "Global Constraints" en el plan de implementación (rutina_ejercicio_id
      // se pone en NULL cuando esa fila se borra/reemplaza en una semana futura).
      porLado: porLadoPorEjercicio.get(rutinaEjercicioId) ?? false,
      tipoMedida: tipoMedidaPorEjercicio.get(rutinaEjercicioId) ?? "repeticiones",
    }))
    .filter((e) => e.ejercicioId);
```

- [ ] **Step 4: `app/entrenamientos/actions.ts` — write the two columns on insert**

Change:
```ts
    const { data: sesionEjercicio, error: errorEjercicio } = await supabase
      .from("sesion_ejercicios")
      .insert({
        sesion_id: sesion.id,
        ejercicio_id: ejercicio.ejercicioId,
        rutina_ejercicio_id: ejercicio.rutinaEjercicioId,
        rpe: ejercicio.rpe,
        comentario: ejercicio.comentario,
      })
      .select("id")
      .single();
```
to:
```ts
    const { data: sesionEjercicio, error: errorEjercicio } = await supabase
      .from("sesion_ejercicios")
      .insert({
        sesion_id: sesion.id,
        ejercicio_id: ejercicio.ejercicioId,
        rutina_ejercicio_id: ejercicio.rutinaEjercicioId,
        rpe: ejercicio.rpe,
        comentario: ejercicio.comentario,
        por_lado: ejercicio.porLado,
        tipo_medida: ejercicio.tipoMedida,
      })
      .select("id")
      .single();
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors left in `app/entrenamientos/RegistrarEntrenamiento.tsx` or `app/entrenamientos/actions.ts`. Remaining errors, if any, are in `PlanSoloLectura.tsx`/`ControlDia.tsx`/`historial/page.tsx` (Task 13).

- [ ] **Step 6: Commit**

```bash
git add app/entrenamientos/RegistrarEntrenamiento.tsx app/entrenamientos/actions.ts
git commit -m "Cargar y guardar porLado/tipoMedida al registrar un entrenamiento"
```

---

### Task 13: Read-only displays — `PlanSoloLectura.tsx`, `ControlDia.tsx`, `historial/page.tsx`

**Files:**
- Modify: `app/entrenamientos/PlanSoloLectura.tsx`
- Modify: `app/admin/entrenamientos/alumnos/[id]/ControlDia.tsx`
- Modify: `app/entrenamientos/historial/page.tsx`

**Interfaces:**
- Consumes: `EjercicioPlanificado`/`EjercicioRegistrado` with `porLado`/`tipoMedida` (Task 3), `SesionHistorial` with `porLado`/`tipoMedida` (Task 3), `formatearRepeticiones`/`sufijoMedida` (Task 2).

- [ ] **Step 1: `PlanSoloLectura.tsx` — objetivo line and registered series suffix**

Change:
```tsx
                      <span className="ml-auto text-xs font-normal normal-case text-muted">
                        {formatearRepeticiones(ej.series, ej.repeticiones)}
                      </span>
```
to:
```tsx
                      <span className="ml-auto text-xs font-normal normal-case text-muted">
                        {formatearRepeticiones(ej.series, ej.repeticiones, {
                          porLado: ej.porLado,
                          tipoMedida: ej.tipoMedida,
                        })}
                      </span>
```

Change:
```tsx
                              <span className="flex items-center gap-1.5 text-ink">
                                <CheckCircle2 className="h-3.5 w-3.5 text-blue-light" />
                                {s.peso}kg × {s.repeticiones}
                              </span>
```
to:
```tsx
                              <span className="flex items-center gap-1.5 text-ink">
                                <CheckCircle2 className="h-3.5 w-3.5 text-blue-light" />
                                {s.peso}kg × {s.repeticiones}
                                {previa.tipoMedida === "tiempo" ? "s" : ""}
                              </span>
```
(this sits inside `previa.series.map((s) => ...)`, where `previa` — defined a few lines above as `sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id)` — is already in scope and is now typed `EjercicioRegistrado`, which has `tipoMedida` from Task 3.)

- [ ] **Step 2: `ControlDia.tsx` — objetivo line and registered series suffix**

Change:
```tsx
                        <span className="text-xs text-muted">
                          {formatearRepeticiones(ej.series, ej.repeticiones)} objetivo
                        </span>
```
to:
```tsx
                        <span className="text-xs text-muted">
                          {formatearRepeticiones(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                          })}{" "}
                          objetivo
                        </span>
```

Change:
```tsx
                              <span
                                key={s.numeroSerie}
                                className="flex items-center gap-1 rounded-md bg-surface px-2.5 py-1 text-xs text-body"
                              >
                                <CheckCircle2 className="h-3 w-3 text-blue-light" />
                                {s.peso}kg × {s.repeticiones}
                              </span>
```
to:
```tsx
                              <span
                                key={s.numeroSerie}
                                className="flex items-center gap-1 rounded-md bg-surface px-2.5 py-1 text-xs text-body"
                              >
                                <CheckCircle2 className="h-3 w-3 text-blue-light" />
                                {s.peso}kg × {s.repeticiones}
                                {registrado.tipoMedida === "tiempo" ? "s" : ""}
                              </span>
```
(`registrado` — `sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id)`, a few lines above — is in scope here too.)

- [ ] **Step 3: `historial/page.tsx` — unit suffix per date group**

Change:
```tsx
                      <div className="flex flex-wrap gap-1.5">
                        {s.series.map((serie) => (
                          <span
                            key={serie.numeroSerie}
                            className="rounded-md bg-surface-high px-2.5 py-1 text-xs text-body"
                          >
                            {serie.peso}kg × {serie.repeticiones}
                          </span>
                        ))}
                      </div>
```
to:
```tsx
                      <div className="flex flex-wrap gap-1.5">
                        {s.series.map((serie) => (
                          <span
                            key={serie.numeroSerie}
                            className="rounded-md bg-surface-high px-2.5 py-1 text-xs text-body"
                          >
                            {serie.peso}kg × {serie.repeticiones}
                            {s.tipoMedida === "tiempo" ? "s" : ""}
                          </span>
                        ))}
                      </div>
```
(`s` here is the outer `h.sesiones.map((s) => ...)` — a `SesionHistorial`, now typed with `tipoMedida` from Task 3 Step 3.)

- [ ] **Step 4: Type-check the whole project**

Run: `npx tsc --noEmit`
Expected: **zero errors** anywhere in the repo — this is the last task touching TS/TSX files.

- [ ] **Step 5: Lint**

Run: `npm run lint`
Expected: no new warnings/errors introduced by this feature (pre-existing warnings, if any, are out of scope).

- [ ] **Step 6: Commit**

```bash
git add app/entrenamientos/PlanSoloLectura.tsx app/admin/entrenamientos/alumnos/\[id\]/ControlDia.tsx app/entrenamientos/historial/page.tsx
git commit -m "Mostrar unidad (x2/seg) en las vistas de solo lectura y el historial"
```

---

### Task 14: End-to-end manual verification

**Files:**
- None — verification only, via the dev server and direct SQL.

**Interfaces:**
- Consumes: the full feature built in Tasks 1-13.

- [ ] **Step 1: Start the dev server**

Run: `npm run dev` (background) and open `http://localhost:3000/admin/entrenamientos`.

- [ ] **Step 2: Admin — create a "por lado" + "por tiempo" exercise on a routine**

In an alumno's constructor (any día), add an exercise from the catalog, open its series/repeticiones modal, toggle **Por lado** on, set series=3 repeticiones="30", toggle **Por tiempo** on. Confirm the badge on the card shows `3x30sx2`. Save ("Confirmar cambios"). Reload the page and confirm the toggle states and badge persisted (proves the RPC round-trip from Task 1 + `obtenerRutinaAlumno` from Task 4).

- [ ] **Step 3: Admin — plantilla round-trip**

From that same block, "Guardar como plantilla". Go to `/admin/entrenamientos/plantillas`, confirm the new plantilla shows `3x30sx2` next to the exercise, edit it (toggle Por lado off) and confirm the display updates to `3x30s`. Apply that plantilla to a different día in the constructor and confirm the applied card carries `tipoMedida: "tiempo"`, `porLado: false` (badge `3x30s`).

- [ ] **Step 4: Alumno — log the exercise**

Log in as the alumno (or use the admin's alumno-preview path this repo already has, if any — otherwise use the alumno's own login), open the día with the por-tiempo exercise, confirm the column header reads "Seg" (not "Reps") and the "Objetivo" line shows the `x2`/`s` suffix matching what the admin set. Enter a value and "Terminar entrenamiento".

- [ ] **Step 5: Verify the denormalized write**

Run via `mcp__supabase__execute_sql`:
```sql
select se.id, se.por_lado, se.tipo_medida, e.nombre
from sesion_ejercicios se
join ejercicios e on e.id = se.ejercicio_id
order by se.created_at desc
limit 5;
```
Expected: the just-logged row has `tipo_medida = 'tiempo'` matching what was set on the routine at logging time.

- [ ] **Step 6: Admin control view + alumno historial**

Back in the admin panel, open "Control" for that día and confirm the registered series show the `s` suffix. As the alumno, open `/entrenamientos/historial` and confirm the same exercise's logged set shows the `s` suffix there too.

- [ ] **Step 7: Report results back to the user**

Summarize what was built, what was verified end-to-end (steps 2-6), and any deviation from the spec/plan encountered along the way (per "corregimos sobre lo construido" — the user wants to review the built result, not re-approve the plan).
