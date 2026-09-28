# Actividades extra — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El alumno registra, edita y borra actividad física hecha por fuera de sus rutinas; la ve junto a sus rutinas en Historial, con un resumen semanal; Rami la ve (sólo lectura) en la ficha del alumno.

**Architecture:** Tabla nueva `actividades_extra` con RLS de dueño; las acciones del alumno escriben con el cliente de su sesión (la base valida el dueño) y el admin lee con la service role tras `getAdminActual()`, como el resto de entrenamiento. Lógica pura (validación, formato, resumen semanal, mezcla por día) en `lib/` con tests; UI sobre `HojaInferior`, `CaraRpe` y las tarjetas de Historial.

**Tech Stack:** Next 16 (App Router, server actions), React 19, Tailwind v4, Supabase (Postgres + RLS, `@supabase/ssr`), Vitest, lucide-react, framer-motion.

**Spec:** `docs/superpowers/specs/2026-09-28-actividades-extra-design.md`

## Global Constraints

- Textos en español rioplatense (voseo), sin copy prescriptivo sobre el cuerpo del alumno.
- `alumno_id` sale siempre de la sesión (`auth.uid()` / `supabase.auth.getUser()`), nunca del formulario.
- Fechas: días calendario de Argentina (`hoyArgentina()`, `fechaISO`, `fechaISODesdeTimestamp`). Nunca `new Date("YYYY-MM-DD")` (lo toma como UTC).
- Sin fechas futuras; nada anterior a 365 días.
- Duración en minutos (1–1440); intensidad 1–4; notas ≤ 280; nombre de "Otro" 1–60.
- Encabezados centrados en mobile, a la izquierda desde `lg` (convención del proyecto).
- Colores: rojo (`blue`/`blue-light`) = entrenamiento de Rami; ámbar (`ambar-light`) = actividad extra; celeste = Historial.
- Migración primero en la base real (MCP `apply_migration`) y el `.sql` versionado en `supabase/migrations/`. Sin push.

## Review Focus

- **Fecha límite de hoy a la noche:** a las 23:30 en Argentina (02:30 UTC del día siguiente) "Hoy" tiene que seguir siendo el día argentino, tanto en la app como en la RLS → test de `leerActividadFormulario` con `hoyISO` explícito y la política con `now() at time zone 'America/Argentina/Buenos_Aires'`.
- **Editar una actividad ajena o borrada:** `guardarActividadAction` con un `id` que no es del alumno no debe tocar nada y debe avisar → la actualización filtra por `id` y `alumno_id` y verifica que afectó una fila.
- **"Otro" sin nombre o con espacios:** tiene que pedir el nombre; con otro tipo, el nombre se descarta → tests en Task 2.
- **Duración personalizada rara** ("0", "1,5", vacío, 2000) → error claro, sin guardar → tests en Task 2.
- **Sesión del domingo a la noche / lunes temprano:** el resumen semanal cuenta lunes a domingo en días argentinos → tests de `inicioDeSemana` y `resumenSemana` en Task 3.

---

### Task 1: Migración `actividades_extra` + RLS

**Files:**
- Create: `supabase/migrations/20260928120000_crear_actividades_extra.sql`

**Interfaces:**
- Produces: tabla `public.actividades_extra(id, alumno_id, fecha, tipo, nombre, duracion_minutos, intensidad, notas, created_at, updated_at)`.

- [ ] **Step 1: Escribir la migración**

```sql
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
```

- [ ] **Step 2: Aplicarla en la base** con `mcp__supabase__apply_migration` (name `crear_actividades_extra`, mismo SQL).

- [ ] **Step 3: Verificar la RLS con una transacción que se deshace** (`execute_sql`), haciéndose pasar por "Alumno de Prueba" (`ddb65ddb-7284-437b-816d-72945b13ab37`) y por otro alumno:

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ddb65ddb-7284-437b-816d-72945b13ab37","role":"authenticated"}', true);
insert into public.actividades_extra (alumno_id, fecha, tipo, duracion_minutos, intensidad)
  values ('ddb65ddb-7284-437b-816d-72945b13ab37', (now() at time zone 'America/Argentina/Buenos_Aires')::date, 'padel', 60, 2);
select count(*) as propias from public.actividades_extra;
rollback;
```
Expected: `propias = 1`. Repetir con `fecha` = mañana → error de RLS; con `alumno_id` de otro alumno → error de RLS; con `sub` de otro alumno, `select count(*)` → 0.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260928120000_crear_actividades_extra.sql
git commit -m "Actividades extra: tabla y RLS"
```

### Task 2: Catálogo, validación y formato (`lib/actividades-extra.ts`)

**Files:**
- Create: `lib/actividades-extra.ts`, `lib/actividades-extra.test.ts`

**Interfaces:**
- Produces:
  - `type ActividadExtra = { id: string; fecha: string; tipo: string; nombre: string | null; duracionMinutos: number; intensidad: number; notas: string | null }`
  - `type DatosActividad = Omit<ActividadExtra, "id">`
  - `TIPOS_ACTIVIDAD: { codigo: string; etiqueta: string }[]`
  - `INTENSIDADES: { valor: 1 | 2 | 3 | 4; etiqueta: string; rpe: number }[]`
  - `DURACIONES_RAPIDAS: number[]` (`[30, 45, 60, 90, 120]`), `DURACION_POR_DEFECTO = 60`, `INTENSIDAD_POR_DEFECTO = 2`
  - `leerActividadFormulario(formData: FormData, hoyISO: string): { ok: true; datos: DatosActividad } | { ok: false; error: string }`
  - `formatearDuracion(minutos: number): string`
  - `nombreActividad(tipo: string, nombre: string | null): string`
  - `etiquetaIntensidad(valor: number): string`
  - `etiquetaSesion(dia: { numeroSemana: number; numeroDia: number; nombre: string | null } | null): string`

- [ ] **Step 1: Tests que fallan** (`lib/actividades-extra.test.ts`):

```ts
import { describe, expect, it } from "vitest";
import { etiquetaSesion, formatearDuracion, leerActividadFormulario, nombreActividad } from "./actividades-extra";

const HOY = "2026-09-28";
function form(campos: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}
const base = { tipo: "padel", fecha: HOY, duracion: "120", intensidad: "2" };

describe("leerActividadFormulario", () => {
  it("acepta una actividad del catálogo y limpia lo opcional", () => {
    expect(leerActividadFormulario(form({ ...base, nombre: "ignorado", notas: "  " }), HOY)).toEqual({
      ok: true,
      datos: { fecha: HOY, tipo: "padel", nombre: null, duracionMinutos: 120, intensidad: 2, notas: null },
    });
  });

  it("'otro' pide nombre y lo guarda recortado", () => {
    expect(leerActividadFormulario(form({ ...base, tipo: "otro", nombre: "   " }), HOY)).toEqual({
      ok: false,
      error: "Contanos qué actividad hiciste.",
    });
    const ok = leerActividadFormulario(form({ ...base, tipo: "otro", nombre: "  Escalada " }), HOY);
    expect(ok.ok && ok.datos.nombre).toBe("Escalada");
  });

  it("rechaza tipos fuera del catálogo", () => {
    expect(leerActividadFormulario(form({ ...base, tipo: "hackeo" }), HOY).ok).toBe(false);
  });

  it("rechaza duraciones fuera de rango o mal escritas", () => {
    for (const duracion of ["", "0", "1,5", "abc", "1441", "-5"]) {
      expect(leerActividadFormulario(form({ ...base, duracion }), HOY)).toEqual({
        ok: false,
        error: "Elegí cuánto duró (entre 1 minuto y 24 horas).",
      });
    }
  });

  it("rechaza intensidades inválidas", () => {
    expect(leerActividadFormulario(form({ ...base, intensidad: "5" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, intensidad: "" }), HOY).ok).toBe(false);
  });

  it("no acepta fechas futuras, inexistentes ni de hace más de un año", () => {
    expect(leerActividadFormulario(form({ ...base, fecha: "2026-09-29" }), HOY)).toEqual({
      ok: false,
      error: "La fecha no puede ser futura.",
    });
    expect(leerActividadFormulario(form({ ...base, fecha: "2026-02-30" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, fecha: "0202-09-28" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, fecha: "2025-09-27" }), HOY).ok).toBe(false);
    expect(leerActividadFormulario(form({ ...base, fecha: "2025-09-28" }), HOY).ok).toBe(true);
  });

  it("recorta notas y limita el largo", () => {
    const ok = leerActividadFormulario(form({ ...base, notas: " Partido con amigos " }), HOY);
    expect(ok.ok && ok.datos.notas).toBe("Partido con amigos");
    expect(leerActividadFormulario(form({ ...base, notas: "x".repeat(281) }), HOY).ok).toBe(false);
  });
});

describe("formatearDuracion", () => {
  it("minutos, horas justas y combinadas", () => {
    expect(formatearDuracion(45)).toBe("45 min");
    expect(formatearDuracion(60)).toBe("1 h");
    expect(formatearDuracion(90)).toBe("1 h 30 min");
    expect(formatearDuracion(125)).toBe("2 h 5 min");
  });
});

describe("nombreActividad", () => {
  it("usa el catálogo, el nombre de 'otro' o un genérico", () => {
    expect(nombreActividad("padel", null)).toBe("Pádel");
    expect(nombreActividad("otro", "Escalada")).toBe("Escalada");
    expect(nombreActividad("hockey", "Hockey")).toBe("Hockey");
    expect(nombreActividad("hockey", null)).toBe("Actividad");
  });
});

describe("etiquetaSesion", () => {
  it("prefiere el nombre del día y si no, semana y día", () => {
    expect(etiquetaSesion({ numeroSemana: 3, numeroDia: 2, nombre: "Piernas" })).toBe("Piernas");
    expect(etiquetaSesion({ numeroSemana: 3, numeroDia: 2, nombre: null })).toBe("Semana 3 · Día 2");
    expect(etiquetaSesion(null)).toBe("Rutina");
  });
});
```

- [ ] **Step 2: Correr y ver que falla:** `npx vitest run lib/actividades-extra.test.ts` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `lib/actividades-extra.ts`**

```ts
/**
 * Actividad física que el alumno hace por fuera de las rutinas del profe.
 * Catálogo, validación del formulario y formato; sin nada de servidor, para
 * usarlo desde la hoja de registro, las acciones y el panel del profe.
 */

export type ActividadExtra = {
  id: string;
  fecha: string;
  tipo: string;
  nombre: string | null;
  duracionMinutos: number;
  intensidad: number;
  notas: string | null;
};

export type DatosActividad = Omit<ActividadExtra, "id">;

/** Sumar una actividad es agregar una línea acá (la base sólo pide un código válido). Los íconos viven en la hoja. */
export const TIPOS_ACTIVIDAD: { codigo: string; etiqueta: string }[] = [
  { codigo: "rugby", etiqueta: "Rugby" },
  { codigo: "padel", etiqueta: "Pádel" },
  { codigo: "futbol", etiqueta: "Fútbol" },
  { codigo: "running", etiqueta: "Running" },
  { codigo: "ciclismo", etiqueta: "Ciclismo" },
  { codigo: "natacion", etiqueta: "Natación" },
  { codigo: "caminata", etiqueta: "Caminata" },
  { codigo: "gimnasio", etiqueta: "Gimnasio / libre" },
  { codigo: "otro", etiqueta: "Otro" },
];

/** Percepción del alumno. `rpe` es la carita de `CaraRpe` que la acompaña. */
export const INTENSIDADES = [
  { valor: 1, etiqueta: "Suave", rpe: 2 },
  { valor: 2, etiqueta: "Moderada", rpe: 5 },
  { valor: 3, etiqueta: "Alta", rpe: 7 },
  { valor: 4, etiqueta: "Muy alta", rpe: 9 },
] as const;

export const DURACIONES_RAPIDAS = [30, 45, 60, 90, 120];
export const DURACION_POR_DEFECTO = 60;
export const INTENSIDAD_POR_DEFECTO = 2;

const MAX_NOMBRE = 60;
const MAX_NOTAS = 280;
const MAX_DIAS_ATRAS = 365;

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

/** "YYYY-MM-DD" que exista de verdad (2026-02-30 no), leído como día calendario. */
function fechaValida(fecha: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  return d.getFullYear() === anio && d.getMonth() === mes - 1 && d.getDate() === dia ? d : null;
}

/** Valida lo que manda la hoja. `hoyISO` es el día de hoy en Argentina (lo pasa el servidor). */
export function leerActividadFormulario(
  formData: FormData,
  hoyISO: string,
): { ok: true; datos: DatosActividad } | { ok: false; error: string } {
  const tipo = texto(formData, "tipo");
  if (!TIPOS_ACTIVIDAD.some((t) => t.codigo === tipo)) return { ok: false, error: "Elegí una actividad." };

  const nombreCrudo = texto(formData, "nombre");
  let nombre: string | null = null;
  if (tipo === "otro") {
    if (!nombreCrudo) return { ok: false, error: "Contanos qué actividad hiciste." };
    if (nombreCrudo.length > MAX_NOMBRE) return { ok: false, error: `El nombre puede tener hasta ${MAX_NOMBRE} letras.` };
    nombre = nombreCrudo;
  }

  const fecha = texto(formData, "fecha");
  const dia = fechaValida(fecha);
  const hoy = fechaValida(hoyISO);
  if (!dia || !hoy) return { ok: false, error: "Elegí una fecha válida." };
  if (fecha > hoyISO) return { ok: false, error: "La fecha no puede ser futura." };
  const diasAtras = Math.round((hoy.getTime() - dia.getTime()) / 86_400_000);
  if (diasAtras > MAX_DIAS_ATRAS) return { ok: false, error: "Elegí una fecha del último año." };

  const duracionTexto = texto(formData, "duracion");
  const duracion = /^\d+$/.test(duracionTexto) ? Number(duracionTexto) : NaN;
  if (!Number.isInteger(duracion) || duracion < 1 || duracion > 1440) {
    return { ok: false, error: "Elegí cuánto duró (entre 1 minuto y 24 horas)." };
  }

  const intensidad = Number(texto(formData, "intensidad"));
  if (!INTENSIDADES.some((i) => i.valor === intensidad)) return { ok: false, error: "Elegí qué tan intensa fue." };

  const notas = texto(formData, "notas");
  if (notas.length > MAX_NOTAS) return { ok: false, error: `La nota puede tener hasta ${MAX_NOTAS} caracteres.` };

  return {
    ok: true,
    datos: { fecha, tipo, nombre, duracionMinutos: duracion, intensidad, notas: notas || null },
  };
}

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30 min". */
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** Nombre para mostrar: el de "Otro", el del catálogo, o el guardado si el código ya no está en el catálogo. */
export function nombreActividad(tipo: string, nombre: string | null): string {
  if (tipo === "otro") return nombre ?? "Otra actividad";
  return TIPOS_ACTIVIDAD.find((t) => t.codigo === tipo)?.etiqueta ?? nombre ?? "Actividad";
}

export function etiquetaIntensidad(valor: number): string {
  return INTENSIDADES.find((i) => i.valor === valor)?.etiqueta ?? "";
}

/** Cómo se nombra una rutina completada: el nombre del día si el profe le puso uno, si no semana y día. */
export function etiquetaSesion(dia: { numeroSemana: number; numeroDia: number; nombre: string | null } | null): string {
  if (!dia) return "Rutina";
  return dia.nombre?.trim() || `Semana ${dia.numeroSemana} · Día ${dia.numeroDia}`;
}
```

- [ ] **Step 4:** `npx vitest run lib/actividades-extra.test.ts` → PASS.
- [ ] **Step 5: Commit** `git add lib/actividades-extra.ts lib/actividades-extra.test.ts && git commit -m "Actividades extra: catálogo, validación y formato"`

### Task 3: Resumen semanal y mezcla por día (`lib/resumen-semanal.ts`)

**Files:**
- Create: `lib/resumen-semanal.ts`, `lib/resumen-semanal.test.ts`

**Interfaces:**
- Produces:
  - `inicioDeSemana(fechaISO: string): string` (lunes)
  - `type ResumenSemana = { desde: string; hasta: string; entrenamientos: number; actividades: number; minutosActividad: number }`
  - `resumenSemana(datos: { fechasSesiones: string[]; actividades: { fecha: string; duracionMinutos: number }[] }, hoyISO: string): ResumenSemana`
  - `type DiaMezclado<S, A> = { fecha: string; sesiones: S[]; actividades: A[] }`
  - `mezclarPorDia<S extends { fecha: string }, A extends { fecha: string }>(sesiones: S[], actividades: A[]): DiaMezclado<S, A>[]` (más reciente primero)

- [ ] **Step 1: Tests que fallan:**

```ts
import { describe, expect, it } from "vitest";
import { inicioDeSemana, mezclarPorDia, resumenSemana } from "./resumen-semanal";

describe("inicioDeSemana", () => {
  it("es el lunes, también para el domingo y a través de meses", () => {
    expect(inicioDeSemana("2026-09-28")).toBe("2026-09-28"); // lunes
    expect(inicioDeSemana("2026-10-04")).toBe("2026-09-28"); // domingo
    expect(inicioDeSemana("2026-10-01")).toBe("2026-09-28");
    expect(inicioDeSemana("2026-03-01")).toBe("2026-02-23");
  });
});

describe("resumenSemana", () => {
  it("cuenta lunes a domingo de la semana de hoy", () => {
    const r = resumenSemana(
      {
        fechasSesiones: ["2026-09-27", "2026-09-28", "2026-09-30", "2026-09-30"],
        actividades: [
          { fecha: "2026-09-27", duracionMinutos: 60 },
          { fecha: "2026-09-29", duracionMinutos: 120 },
          { fecha: "2026-10-01", duracionMinutos: 90 },
        ],
      },
      "2026-10-01",
    );
    expect(r).toEqual({ desde: "2026-09-28", hasta: "2026-10-04", entrenamientos: 3, actividades: 2, minutosActividad: 210 });
  });

  it("semana vacía", () => {
    expect(resumenSemana({ fechasSesiones: [], actividades: [] }, "2026-09-28")).toMatchObject({
      entrenamientos: 0,
      actividades: 0,
      minutosActividad: 0,
    });
  });
});

describe("mezclarPorDia", () => {
  it("agrupa por fecha, más reciente primero, sólo días con algo", () => {
    const dias = mezclarPorDia(
      [{ fecha: "2026-09-26", id: "s1" }, { fecha: "2026-09-28", id: "s2" }],
      [{ fecha: "2026-09-28", id: "a1" }, { fecha: "2026-09-27", id: "a2" }],
    );
    expect(dias.map((d) => [d.fecha, d.sesiones.map((s) => s.id), d.actividades.map((a) => a.id)])).toEqual([
      ["2026-09-28", ["s2"], ["a1"]],
      ["2026-09-27", [], ["a2"]],
      ["2026-09-26", ["s1"], []],
    ]);
  });
});
```

- [ ] **Step 2:** `npx vitest run lib/resumen-semanal.test.ts` → FAIL.
- [ ] **Step 3: Implementar:**

```ts
/**
 * Semana del alumno: resumen de lunes a domingo y la lista de días que mezcla
 * rutinas completadas y actividades extra. Todo sobre fechas "YYYY-MM-DD" de
 * Argentina, para reusarlo el día que haya gráficos de carga semanal.
 */
import { fechaISO } from "./fecha";

function parsear(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

/** El lunes de la semana de `fecha`. */
export function inicioDeSemana(fecha: string): string {
  const d = parsear(fecha);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return fechaISO(d);
}

export type ResumenSemana = {
  desde: string;
  hasta: string;
  entrenamientos: number;
  actividades: number;
  minutosActividad: number;
};

export function resumenSemana(
  datos: { fechasSesiones: string[]; actividades: { fecha: string; duracionMinutos: number }[] },
  hoyISO: string,
): ResumenSemana {
  const desde = inicioDeSemana(hoyISO);
  const fin = parsear(desde);
  fin.setDate(fin.getDate() + 6);
  const hasta = fechaISO(fin);
  const enSemana = (fecha: string) => fecha >= desde && fecha <= hasta;
  const actividades = datos.actividades.filter((a) => enSemana(a.fecha));
  return {
    desde,
    hasta,
    entrenamientos: datos.fechasSesiones.filter(enSemana).length,
    actividades: actividades.length,
    minutosActividad: actividades.reduce((total, a) => total + a.duracionMinutos, 0),
  };
}

export type DiaMezclado<S, A> = { fecha: string; sesiones: S[]; actividades: A[] };

/** Días con alguna rutina o actividad, del más reciente al más viejo. */
export function mezclarPorDia<S extends { fecha: string }, A extends { fecha: string }>(
  sesiones: S[],
  actividades: A[],
): DiaMezclado<S, A>[] {
  const dias = new Map<string, DiaMezclado<S, A>>();
  const dia = (fecha: string) => dias.get(fecha) ?? dias.set(fecha, { fecha, sesiones: [], actividades: [] }).get(fecha)!;
  for (const s of sesiones) dia(s.fecha).sesiones.push(s);
  for (const a of actividades) dia(a.fecha).actividades.push(a);
  return [...dias.values()].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}
```

- [ ] **Step 4:** PASS. **Step 5: Commit** `git commit -m "Actividades extra: resumen semanal y días mezclados"`

### Task 4: Lecturas de servidor y acciones del alumno

**Files:**
- Create: `lib/actividades-extra-server.ts`, `app/entrenamientos/historial/actividades-actions.ts`

**Interfaces:**
- Consumes: `ActividadExtra`, `leerActividadFormulario`, `etiquetaSesion` (Task 2).
- Produces:
  - `type SesionReciente = { id: string; fecha: string; etiqueta: string }`
  - `listarActividadesAlumno(desdeISO: string): Promise<ActividadExtra[]>` (cliente de la sesión, RLS)
  - `listarActividadesParaProfe(alumnoId: string, desdeISO: string): Promise<ActividadExtra[]>` (service role)
  - `listarSesionesRecientes(alumnoId: string, desdeISO: string, comoProfe: boolean): Promise<SesionReciente[]>`
  - `guardarActividadAction(formData: FormData): Promise<{ ok: true } | { ok: false; error: string }>` (con `id` en el form edita)
  - `borrarActividadAction(id: string): Promise<{ ok: true } | { ok: false; error: string }>`

- [ ] **Step 1: `lib/actividades-extra-server.ts`** — `import "server-only"`; mapea filas (`duracion_minutos` → `duracionMinutos`); `listarActividadesAlumno` usa `createClient()` y `auth.getUser()` (sin sesión → `[]`), filtra `alumno_id = user.id` y `fecha >= desdeISO`, orden `fecha desc, created_at desc`; `listarActividadesParaProfe` igual con `supabaseAdmin`. `listarSesionesRecientes` lee `sesiones` (`id, created_at, dia:entrenamiento_dias(numero_semana, numero_dia, nombre)`) con `created_at >= inicioDeDiaArgentinaISO(desde)`, y devuelve `fecha: fechaISODesdeTimestamp(created_at)`, `etiqueta: etiquetaSesion(...)`.
- [ ] **Step 2: acciones** (`"use server"`): `alumnoActivoDeLaSesion()` → `createClient()`, `getUser()`, `select id, activo from alumnos where id = user.id` (RLS: el alumno lee su fila); si no hay fila o no está activo → error "Tu cuenta no puede registrar actividades en este momento.". `guardarActividadAction`: valida con `leerActividadFormulario(formData, fechaISO(hoyArgentina()))`; sin `id` → `insert({ alumno_id: user.id, fecha, tipo, nombre, duracion_minutos, intensidad, notas })`; con `id` → `update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id).eq("alumno_id", user.id).select("id")` y si no volvió ninguna fila → "No encontramos esa actividad.". `borrarActividadAction`: `delete().eq("id", id).eq("alumno_id", user.id).select("id")`, misma verificación. Errores de base → "No se pudo guardar. Probá de nuevo." (loguear con `console.error("[actividades]", …)`). `revalidatePath` de `/entrenamientos/historial`, `/entrenamientos` y `/admin/entrenamientos/alumnos/${user.id}`.
- [ ] **Step 3:** `npx tsc --noEmit -p .` y `npx eslint lib/actividades-extra-server.ts app/entrenamientos/historial/actividades-actions.ts` → sin errores.
- [ ] **Step 4: Commit** `git commit -m "Actividades extra: lecturas y acciones del alumno"`

### Task 5: Hoja "Registrar actividad"

**Files:**
- Create: `components/actividades/HojaActividad.tsx`, `components/actividades/BotonRegistrarActividad.tsx`

**Interfaces:**
- Consumes: `HojaInferior({ abierto, etiqueta, onCerrar, children })`, `CaraRpe({ valor, className })`, `useConfirm()` (`confirm({ title, description, confirmLabel, danger })` → `Promise<boolean>`, más `dialog` a renderizar), Task 2 y Task 4.
- Produces:
  - `HojaActividad({ abierto, onCerrar, hoyISO, actividad }: { abierto: boolean; onCerrar: () => void; hoyISO: string; actividad: ActividadExtra | null })` — `actividad` null = nueva.
  - `BotonRegistrarActividad({ hoyISO, variante }: { hoyISO: string; variante: "principal" | "discreto" })`.

- [ ] **Step 1:** `HojaActividad` (cliente). Estado inicial desde `actividad` o defaults (sin tipo elegido, hoy, 60 min, intensidad 2). Se remonta con `key` por actividad/apertura para resetear. Contenido:
  - Título "Registrar actividad" / "Editar actividad".
  - Actividad: grilla de 3 columnas de pastillas (`min-h-12`), ícono lucide por código (`rugby`→`Volleyball`… mapa local con `Activity` de reserva) y etiqueta; seleccionada en ámbar (`border-ambar-light bg-ambar-light/15 text-ink`). "Otro" muestra input de nombre (`maxLength` 60, autofocus).
  - Fecha: pastillas "Hoy" · "Ayer" · "Otra fecha"; la última muestra `<input type="date" max={hoyISO} min={hoy-365}>`.
  - Duración: pastillas de `DURACIONES_RAPIDAS` con `formatearDuracion` + "Otra" que muestra dos inputs numéricos (horas 0–24, minutos 0–59) que se suman.
  - Intensidad: 4 botones en fila con `CaraRpe` (`rpe`) y la etiqueta.
  - Notas: botón "Agregar una nota" que despliega `textarea` (`maxLength` 280).
  - Pie: "Guardar" (deshabilitado sin tipo; `useTransition` + `guardarActividadAction(formData)`), y al editar "Borrar" con `confirm({ title: "¿Borrar esta actividad?", confirmLabel: "Borrar", danger: true })` → `borrarActividadAction`. Error en línea con `AlertCircle`. Al guardar/borrar bien, `onCerrar()`.
  - Botones con `type="button"`, `aria-pressed` en las pastillas, `focus-visible:ring-ambar-light`.
- [ ] **Step 2:** `BotonRegistrarActividad`: estado `abierto` + un contador para la `key` de la hoja. `principal` = botón ámbar lleno (`Plus` + "Registrar actividad"); `discreto` = pastilla con borde (`Plus` + "Registrar actividad extra").
- [ ] **Step 3:** tsc + eslint sobre `components/actividades`. **Step 4: Commit** `git commit -m "Actividades extra: hoja para registrar y editar"`

### Task 6: Historial — "Esta semana", "Actividad reciente" y calendario

**Files:**
- Create: `app/entrenamientos/historial/EstaSemana.tsx`, `app/entrenamientos/historial/ActividadReciente.tsx`
- Modify: `app/entrenamientos/historial/page.tsx`, `app/entrenamientos/historial/CalendarioActividad.tsx`

**Interfaces:**
- Consumes: Tasks 2–5, `CalendarioActividadData`.
- Produces: `EstaSemana({ resumen, hoyISO })`, `ActividadReciente({ dias, hoyISO })` con `dias: DiaMezclado<SesionReciente, ActividadExtra>[]`; `CalendarioActividad` gana la prop opcional `fechasExtra?: string[]`.

- [ ] **Step 1:** `page.tsx`: `desde` = primer día del mes de hace 2 meses (el mismo rango del calendario); en paralelo `listarActividadesAlumno(desde)` y `listarSesionesRecientes(alumno.id, hace30, false)`; `resumenSemana` con las sesiones de la semana; `mezclarPorDia(sesiones, actividades de los últimos 30 días)`; `fechasExtra` = fechas únicas de las actividades. Orden de tarjetas: `EstaSemana`, `CalendarioActividad`, `ActividadReciente`, y el resto como estaba.
- [ ] **Step 2:** `EstaSemana` (servidor): tarjeta con `estiloGradienteTarjeta(0, 1, RGB_CELESTE)`, título "Esta semana" y rango "28/09 al 04/10"; tres cifras (Entrenamientos · Actividades extra · Tiempo extra con `formatearDuracion`, "—" si 0) en grilla de 3; debajo `BotonRegistrarActividad variante="principal"`.
- [ ] **Step 3:** `ActividadReciente` (cliente): lista por día ("Lun 28 de sep", "Hoy", "Ayer"); rutina = fila con mosaico rojo `Dumbbell`, "Rutina completada" y la etiqueta; actividad extra = fila tocable con mosaico ámbar, nombre, chip "Actividad extra", "2 h · Moderada" y la nota; tocarla abre `HojaActividad` con esa actividad. Vacío: "Todavía no hay actividad en los últimos 30 días.".
- [ ] **Step 4:** `CalendarioActividad`: puntito `bg-ambar-light` abajo en las celdas cuya fecha está en `fechasExtra`; `aria-label` suma "· Actividad extra"; leyenda suma "Actividad extra".
- [ ] **Step 5:** tsc + eslint + `npx vitest run`. **Step 6: Commit** `git commit -m "Historial: esta semana, actividad reciente y actividad extra en el calendario"`

### Task 7: Atajo en Entrenamiento

**Files:**
- Modify: `app/entrenamientos/page.tsx`

- [ ] **Step 1:** Si hay alumno activo, al final de `<main>` (después de `EntrenamientoDashboard`), `<div className="flex justify-center lg:justify-start"><BotonRegistrarActividad hoyISO={...} variante="discreto" /></div>`.
- [ ] **Step 2:** tsc + eslint. **Step 3: Commit** `git commit -m "Entrenamiento: atajo para registrar actividad extra"`

### Task 8: Tarjeta en la ficha del alumno (admin)

**Files:**
- Create: `components/actividades/ActividadExtraAdmin.tsx`
- Modify: `app/admin/entrenamientos/alumnos/[id]/page.tsx`, `app/admin/entrenamientos/alumnos/[id]/AlumnoDetalle.tsx`

**Interfaces:**
- Produces: `ActividadExtraAdmin({ resumen, actividades }: { resumen: ResumenSemana; actividades: ActividadExtra[] })` (sin hooks).

- [ ] **Step 1:** `page.tsx`: sumar `listarActividadesParaProfe(id, hace30)` y `listarSesionesRecientes(id, lunes, true)` al `Promise.all`; armar `actividadExtra = { resumen, actividades }` y pasarlo a `AlumnoDetalle`.
- [ ] **Step 2:** `AlumnoDetalle`: prop `actividadExtra` y `<ActividadExtraAdmin {...actividadExtra} />` en la grilla, después de `FotosProgresoAdmin`.
- [ ] **Step 3:** `ActividadExtraAdmin`: tarjeta `bg-surface p-5` con título "Actividad extra" (ícono ámbar), subtítulo "Declarada por el alumno"; resumen de la semana (entrenamientos, actividades extra, tiempo extra); lista de los últimos 30 días: fecha, nombre, "2 h · Moderada", nota. Vacío: "No registró actividad extra en los últimos 30 días.". Sin botones.
- [ ] **Step 4:** tsc + eslint. **Step 5: Commit** `git commit -m "Admin: actividad extra del alumno en su ficha"`

### Task 9: Verificación de punta a punta

- [ ] **Step 1:** `npx tsc --noEmit -p .`, `npx eslint` sobre los archivos tocados, `npx vitest run` → todo verde.
- [ ] **Step 2:** Navegador con "Alumno de Prueba" (cookie generada con service role, archivo borrado al final): registrar Pádel hoy 2 h moderada; "Otro" con nombre, ayer, duración personalizada; ver "Esta semana", "Actividad reciente" y el puntito del calendario; editar una; borrar otra; atajo de Entrenamiento; celular y compu.
- [ ] **Step 3:** Ficha del alumno de prueba en el admin (sesión admin del navegador de pruebas): la tarjeta muestra lo registrado.
- [ ] **Step 4:** Limpiar: borrar las actividades de prueba de la cuenta de prueba (`delete from actividades_extra where alumno_id = 'ddb65ddb-…'`).
