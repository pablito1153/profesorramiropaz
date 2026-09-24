# Tips de Nutrición Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dejar que Rami cargue y edite tips cortos (qué comer antes/después de entrenar, hidratación, mareos, sueño, etc.) desde el panel admin, y que los alumnos los vean agrupados por categoría en la pestaña Contenido de Nutrición.

**Architecture:** Tabla nueva `nutricion_tips` con RLS calcada de `nutricion_recetas`. Capa de datos server-only en `lib/nutricion-tips.ts` (mismo patrón que `lib/nutricion-imc.ts`), más una función pura de agrupación en `lib/tips.ts` (mismo patrón que `lib/imc.ts`, sin `server-only`, para poder importarla desde componentes cliente). Vista pública como Server Component nuevo (`TipsNutricion`) usando `<details>/<summary>` nativo, sin JS de acordeón a mano. Panel admin nuevo en `/admin/nutricion/tips` con lista + modal (`HojaInferior`) para crear/editar, sin páginas separadas porque el tip es chico (4 campos, sin imagen).

**Tech Stack:** Next.js App Router (Server Components + Server Actions), Supabase (Postgres + RLS), Tailwind, vitest para los tests de lógica pura.

**Spec:** `docs/superpowers/specs/2026-09-21-tips-nutricion-design.md`

## Global Constraints

- `categoria` es texto libre (sin catálogo separado), tal como decidió el spec.
- Sin imágenes ni adjuntos en los tips.
- Sin páginas dedicadas "nueva"/"editar" en el admin — todo vía modal (`HojaInferior`).
- Estilo visual: vista del alumno usa verde/celeste (paleta de Nutrición); panel admin usa azul (paleta de `/admin`, ya usada en `PanelSugerencias`/`FormularioReceta`).
- Este proyecto no testea componentes React ni server actions con vitest (no hay precedente en el repo); solo la lógica pura (`lib/*.ts` sin `server-only`) lleva tests unitarios, como `lib/imc.test.ts`. El resto se verifica manualmente con el dev server.

---

### Task 1: Migración `nutricion_tips` + RLS

**Files:**
- Create: `supabase/migrations/<timestamp>_crear_nutricion_tips.sql` (el timestamp exacto lo da `mcp__supabase__apply_migration`, copiarlo tal cual del nombre de versión que devuelve)

**Interfaces:**
- Produces: tabla `public.nutricion_tips(id uuid, categoria text, titulo text, contenido text, orden smallint, estado text, created_at timestamptz, updated_at timestamptz)`, políticas RLS `"alumnos leen tips publicados"` y `"admins gestionan tips nutricion"`.

- [ ] **Step 1: Aplicar la migración a la base real vía MCP**

Usar la tool `mcp__supabase__apply_migration` con `name: "crear_nutricion_tips"` y este `query`:

```sql
create table public.nutricion_tips (
  id         uuid primary key default gen_random_uuid(),
  categoria  text not null check (length(btrim(categoria)) > 0),
  titulo     text not null check (length(btrim(titulo)) > 0),
  contenido  text not null check (length(btrim(contenido)) > 0),
  orden      smallint not null default 0 check (orden >= 0),
  estado     text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index nutricion_tips_estado_orden_idx
  on public.nutricion_tips (estado, orden);

alter table public.nutricion_tips enable row level security;

create policy "alumnos leen tips publicados"
  on public.nutricion_tips for select to authenticated
  using (estado = 'publicada' and public.nutricion_es_alumno_activo());

create policy "admins gestionan tips nutricion"
  on public.nutricion_tips for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());
```

- [ ] **Step 2: Verificar que la tabla quedó bien armada**

Ejecutar con `mcp__supabase__execute_sql`:

```sql
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'nutricion_tips'
order by ordinal_position;
```

Esperado: 8 columnas (`id`, `categoria`, `titulo`, `contenido`, `orden`, `estado`, `created_at`, `updated_at`).

- [ ] **Step 3: Copiar la migración al repo para versionarla**

Con `mcp__supabase__list_migrations`, ubicar la entrada `crear_nutricion_tips` y tomar su `version` (ej. `20260921160000`). Crear el archivo local `supabase/migrations/<version>_crear_nutricion_tips.sql` con el mismo SQL exacto del Step 1 (usar la herramienta Write).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/<version>_crear_nutricion_tips.sql
git commit -m "Crear tabla nutricion_tips con RLS"
```

---

### Task 2: `lib/tips.ts` — agrupación pura + test

**Files:**
- Create: `lib/tips.ts`
- Create: `lib/tips.test.ts`

**Interfaces:**
- Consumes: nada (tipos propios, sin importar `lib/nutricion-tips.ts` para no arrastrar `server-only`).
- Produces: `type TipParaAgrupar = { categoria: string; [clave: string]: unknown }` — en la práctica se usa con `TipNutricion` de Task 3, pero la función solo mira `categoria`, así que acepta cualquier objeto con esa forma; `function agruparTipsPorCategoria<T extends { categoria: string }>(tips: T[]): { categoria: string; tips: T[] }[]`.

- [ ] **Step 1: Escribir el test que falla**

```typescript
// lib/tips.test.ts
import { describe, expect, it } from "vitest";
import { agruparTipsPorCategoria } from "./tips";

describe("agruparTipsPorCategoria", () => {
  it("agrupa manteniendo el orden de aparición de cada categoría", () => {
    const tips = [
      { categoria: "Hidratación", titulo: "A" },
      { categoria: "Sueño", titulo: "B" },
      { categoria: "Hidratación", titulo: "C" },
    ];

    const grupos = agruparTipsPorCategoria(tips);

    expect(grupos.map((g) => g.categoria)).toEqual(["Hidratación", "Sueño"]);
    expect(grupos[0].tips.map((t) => t.titulo)).toEqual(["A", "C"]);
    expect(grupos[1].tips.map((t) => t.titulo)).toEqual(["B"]);
  });

  it("devuelve una lista vacía si no hay tips", () => {
    expect(agruparTipsPorCategoria([])).toEqual([]);
  });
});
```

- [ ] **Step 2: Correr el test para confirmar que falla**

Run: `npx vitest run lib/tips.test.ts`
Expected: FAIL — `lib/tips.ts` no existe todavía (`Cannot find module './tips'`).

- [ ] **Step 3: Implementar `lib/tips.ts`**

```typescript
// lib/tips.ts

/**
 * Agrupa tips por `categoria` preservando el orden de aparición: la lista de
 * entrada ya viene ordenada por `orden` (ver `listarTipsPublicados` en
 * lib/nutricion-tips.ts), así que la primera vez que aparece cada categoría
 * define su posición entre los grupos, sin necesitar una tabla de
 * categorías aparte.
 */
export function agruparTipsPorCategoria<T extends { categoria: string }>(
  tips: T[],
): { categoria: string; tips: T[] }[] {
  const grupos: { categoria: string; tips: T[] }[] = [];
  const indice = new Map<string, { categoria: string; tips: T[] }>();

  for (const tip of tips) {
    let grupo = indice.get(tip.categoria);
    if (!grupo) {
      grupo = { categoria: tip.categoria, tips: [] };
      indice.set(tip.categoria, grupo);
      grupos.push(grupo);
    }
    grupo.tips.push(tip);
  }

  return grupos;
}
```

- [ ] **Step 4: Correr el test para confirmar que pasa**

Run: `npx vitest run lib/tips.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/tips.ts lib/tips.test.ts
git commit -m "Agregar agruparTipsPorCategoria con tests"
```

---

### Task 3: `lib/nutricion-tips.ts` — capa de datos

**Files:**
- Create: `lib/nutricion-tips.ts`

**Interfaces:**
- Consumes: `createClient` de `./supabase/server` (mismo helper que `lib/nutricion-imc.ts:2`).
- Produces: `type EstadoTip = "borrador" | "publicada"`; `type TipNutricion = { id: string; categoria: string; titulo: string; contenido: string; orden: number; estado: EstadoTip; creadoEn: string; actualizadoEn: string }`; `async function listarTipsPublicados(): Promise<TipNutricion[]>`; `async function listarTipsAdmin(): Promise<TipNutricion[]>`.

- [ ] **Step 1: Implementar el archivo**

```typescript
// lib/nutricion-tips.ts
import "server-only";
import { createClient } from "./supabase/server";

export type EstadoTip = "borrador" | "publicada";

export type TipNutricion = {
  id: string;
  categoria: string;
  titulo: string;
  contenido: string;
  orden: number;
  estado: EstadoTip;
  creadoEn: string;
  actualizadoEn: string;
};

type FilaTip = {
  id: string;
  categoria: string;
  titulo: string;
  contenido: string;
  orden: number;
  estado: EstadoTip;
  created_at: string;
  updated_at: string;
};

const COLUMNAS = "id, categoria, titulo, contenido, orden, estado, created_at, updated_at";

function mapear(fila: FilaTip): TipNutricion {
  return {
    id: fila.id,
    categoria: fila.categoria,
    titulo: fila.titulo,
    contenido: fila.contenido,
    orden: fila.orden,
    estado: fila.estado,
    creadoEn: fila.created_at,
    actualizadoEn: fila.updated_at,
  };
}

function errorConsulta(nombre: string, error: { message: string } | null): never {
  console.error(`[nutricion-tips] ${nombre}:`, error?.message);
  throw new Error(`No se pudo cargar ${nombre}.`);
}

/** Tips visibles para alumnos: solo publicados, ordenados por `orden` (ese orden también define el orden de las categorías agrupadas — ver lib/tips.ts). */
export async function listarTipsPublicados(): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_tips")
    .select(COLUMNAS)
    .eq("estado", "publicada")
    .order("orden");
  if (error) errorConsulta("los tips", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}

/** Todos los tips (borrador y publicada) para el panel admin. */
export async function listarTipsAdmin(): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_tips")
    .select(COLUMNAS)
    .order("orden");
  if (error) errorConsulta("los tips del administrador", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: sin errores nuevos relacionados a `lib/nutricion-tips.ts`.

- [ ] **Step 3: Commit**

```bash
git add lib/nutricion-tips.ts
git commit -m "Agregar capa de datos de tips de nutricion"
```

---

### Task 4: Vista pública `TipsNutricion`

**Files:**
- Create: `components/nutricion/TipsNutricion.tsx`
- Modify: `app/nutricion/page.tsx`

**Interfaces:**
- Consumes: `TipNutricion` (tipo, de `@/lib/nutricion-tips`), `agruparTipsPorCategoria` (de `@/lib/tips`).
- Produces: `function TipsNutricion({ tips }: { tips: TipNutricion[] }): JSX.Element | null`.

- [ ] **Step 1: Implementar el componente**

```tsx
// components/nutricion/TipsNutricion.tsx
import { Lightbulb } from "lucide-react";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";

/**
 * Card de tips de la pestaña "Contenido" de Nutrición. Server Component
 * puro: el acordeón usa <details>/<summary> nativo, no hace falta estado de
 * React para abrir/cerrar cada tip. No se renderiza si no hay tips
 * publicados (evita un estado vacío innecesario en una pantalla que ya
 * tiene IMC y recetas).
 */
export function TipsNutricion({ tips }: { tips: TipNutricion[] }) {
  if (tips.length === 0) return null;

  const grupos = agruparTipsPorCategoria(tips);

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-surface-high bg-surface p-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Consejos</p>
        <h2 className="mt-1 text-lg font-extrabold text-ink">Tips</h2>
      </div>

      <div className="flex flex-col gap-5">
        {grupos.map((grupo) => (
          <div key={grupo.categoria} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-celeste-light">
              <Lightbulb className="h-3.5 w-3.5" />
              {grupo.categoria}
            </h3>
            <div className="flex flex-col gap-2">
              {grupo.tips.map((tip) => (
                <details
                  key={tip.id}
                  className="group rounded-lg bg-surface-high px-4 py-3 open:pb-3.5"
                >
                  <summary className="cursor-pointer list-none text-sm font-bold text-ink marker:hidden">
                    {tip.titulo}
                  </summary>
                  <p className="mt-2 text-sm text-body">{tip.contenido}</p>
                </details>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Cablear la carga de datos en la página**

En `app/nutricion/page.tsx`, agregar el import de `listarTipsPublicados` y de `TipsNutricion`, sumar la consulta al `Promise.all` y renderizar la card entre `ModuloImc` y `BibliotecaNutricion`:

```typescript
// app/nutricion/page.tsx (reemplazar el archivo completo)
import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { obtenerUltimaMedicionImc } from "@/lib/nutricion-imc";
import { listarTipsPublicados } from "@/lib/nutricion-tips";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { ModuloImc } from "@/components/nutricion/ModuloImc";
import { TipsNutricion } from "@/components/nutricion/TipsNutricion";
import { BibliotecaNutricion } from "./BibliotecaNutricion";
import { TabsNutricion } from "./TabsNutricion";

export default async function NutricionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const [catalogos, recetas, medicionImc, tips] = await Promise.all([
    listarCatalogosNutricion(),
    listarRecetasPublicadas(),
    obtenerUltimaMedicionImc(),
    listarTipsPublicados(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-8 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 pr-12 lg:pr-0">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Ideas para tu día</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Nutrición
        </h1>
        <p className="max-w-xl text-body">Índice de masa corporal y recetas para tus días.</p>
      </header>

      <TabsNutricion activo="contenido" />

      <ModuloImc medicionInicial={medicionImc} objetivos={catalogos.objetivos} />

      <TipsNutricion tips={tips} />

      <BibliotecaNutricion objetivos={catalogos.objetivos} recetas={recetas} />
      <DisclaimerNutricion />
    </main>
  );
}
```

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: sin errores.

- [ ] **Step 4: Commit**

```bash
git add components/nutricion/TipsNutricion.tsx app/nutricion/page.tsx
git commit -m "Mostrar tips publicados en la pestana Contenido de Nutricion"
```

---

### Task 5: Server actions del admin

**Files:**
- Create: `app/admin/nutricion/tips/actions.ts`

**Interfaces:**
- Consumes: `getAdminActual` (de `@/lib/admin-auth`), `createClient` (de `@/lib/supabase/server`), `EstadoTip` (tipo, de `@/lib/nutricion-tips`).
- Produces: `type ResultadoTip = { ok: true; id?: string } | { ok: false; error: string }`; `async function guardarTipAction(formData: FormData): Promise<ResultadoTip>`; `async function cambiarEstadoTipAction(id: string, estado: EstadoTip): Promise<ResultadoTip>`; `async function eliminarTipAction(id: string): Promise<ResultadoTip>`.

- [ ] **Step 1: Implementar el archivo**

```typescript
// app/admin/nutricion/tips/actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import type { EstadoTip } from "@/lib/nutricion-tips";
import { createClient } from "@/lib/supabase/server";

export type ResultadoTip = { ok: true; id?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ESTADOS: EstadoTip[] = ["borrador", "publicada"];

function revalidarTips() {
  revalidatePath("/admin/nutricion/tips");
  revalidatePath("/nutricion");
}

export async function guardarTipAction(formData: FormData): Promise<ResultadoTip> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const idRecibido = String(formData.get("id") ?? "").trim();
  const esNuevo = !idRecibido;
  if (!esNuevo && !UUID.test(idRecibido)) return { ok: false, error: "El tip no es válido." };

  const categoria = String(formData.get("categoria") ?? "").trim();
  const titulo = String(formData.get("titulo") ?? "").trim();
  const contenido = String(formData.get("contenido") ?? "").trim();
  const estado = String(formData.get("estado") ?? "borrador") as EstadoTip;
  const orden = Number(formData.get("orden") ?? 0);

  if (categoria.length < 2) return { ok: false, error: "La categoría debe tener al menos 2 caracteres." };
  if (titulo.length < 3) return { ok: false, error: "El título debe tener al menos 3 caracteres." };
  if (contenido.length < 10) return { ok: false, error: "Agregá un contenido un poco más completo." };
  if (!ESTADOS.includes(estado)) return { ok: false, error: "El estado no es válido." };
  if (!Number.isFinite(orden) || orden < 0) return { ok: false, error: "El orden no es válido." };

  const datos = { categoria, titulo, contenido, estado, orden };

  if (esNuevo) {
    const { data, error } = await supabase.from("nutricion_tips").insert(datos).select("id").single();
    if (error) {
      console.error("[nutricion-tips] crear:", error.message);
      return { ok: false, error: "No se pudo crear el tip." };
    }
    revalidarTips();
    return { ok: true, id: data.id };
  }

  const { error } = await supabase
    .from("nutricion_tips")
    .update({ ...datos, updated_at: new Date().toISOString() })
    .eq("id", idRecibido);
  if (error) {
    console.error("[nutricion-tips] actualizar:", error.message);
    return { ok: false, error: "No se pudo guardar el tip." };
  }
  revalidarTips();
  return { ok: true, id: idRecibido };
}

export async function cambiarEstadoTipAction(id: string, estado: EstadoTip): Promise<ResultadoTip> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id) || !ESTADOS.includes(estado)) return { ok: false, error: "Datos inválidos." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase
    .from("nutricion_tips")
    .update({ estado, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "No se pudo cambiar el estado." };

  revalidarTips();
  return { ok: true };
}

export async function eliminarTipAction(id: string): Promise<ResultadoTip> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id)) return { ok: false, error: "El tip no es válido." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase.from("nutricion_tips").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar el tip." };

  revalidarTips();
  return { ok: true };
}
```

- [ ] **Step 2: Verificar tipos**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: sin errores.

- [ ] **Step 3: Commit**

```bash
git add app/admin/nutricion/tips/actions.ts
git commit -m "Agregar server actions para administrar tips"
```

---

### Task 6: Panel admin de tips

**Files:**
- Create: `app/admin/nutricion/tips/PanelTips.tsx`
- Create: `app/admin/nutricion/tips/page.tsx`
- Modify: `app/admin/nutricion/page.tsx:1-49` (agregar el botón "Tips" en el header, mismo patrón que "Sugerencias")

**Interfaces:**
- Consumes: `TipNutricion`, `EstadoTip` (de `@/lib/nutricion-tips`); `guardarTipAction`, `cambiarEstadoTipAction`, `eliminarTipAction` (de `./actions`); `HojaInferior` (de `@/components/HojaInferior`); `agruparTipsPorCategoria` (de `@/lib/tips`).
- Produces: `function PanelTips({ tipsIniciales }: { tipsIniciales: TipNutricion[] }): JSX.Element`.

- [ ] **Step 1: Implementar `PanelTips.tsx`**

```tsx
// app/admin/nutricion/tips/PanelTips.tsx
"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { EstadoTip, TipNutricion } from "@/lib/nutricion-tips";
import { cambiarEstadoTipAction, eliminarTipAction, guardarTipAction } from "./actions";

const CAMPO =
  "hover-field w-full rounded-md bg-surface-high px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light";

type FormularioTip = { id: string | null; categoria: string; titulo: string; contenido: string; orden: string; estado: EstadoTip };

const VACIO: FormularioTip = { id: null, categoria: "", titulo: "", contenido: "", orden: "0", estado: "borrador" };

export function PanelTips({ tipsIniciales }: { tipsIniciales: TipNutricion[] }) {
  const [tips, setTips] = useState(tipsIniciales);
  const [formulario, setFormulario] = useState<FormularioTip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [procesando, empezarTransicion] = useTransition();

  const grupos = agruparTipsPorCategoria(tips);

  function abrirNuevo() {
    setError(null);
    setFormulario(VACIO);
  }

  function abrirEdicion(tip: TipNutricion) {
    setError(null);
    setFormulario({
      id: tip.id,
      categoria: tip.categoria,
      titulo: tip.titulo,
      contenido: tip.contenido,
      orden: String(tip.orden),
      estado: tip.estado,
    });
  }

  function guardar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formulario) return;
    setError(null);

    const datos = new FormData();
    if (formulario.id) datos.set("id", formulario.id);
    datos.set("categoria", formulario.categoria);
    datos.set("titulo", formulario.titulo);
    datos.set("contenido", formulario.contenido);
    datos.set("orden", formulario.orden);
    datos.set("estado", formulario.estado);

    empezarTransicion(async () => {
      const resultado = await guardarTipAction(datos);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }

      const guardado: TipNutricion = {
        id: resultado.id ?? formulario.id ?? "",
        categoria: formulario.categoria.trim(),
        titulo: formulario.titulo.trim(),
        contenido: formulario.contenido.trim(),
        orden: Number(formulario.orden) || 0,
        estado: formulario.estado,
        creadoEn: new Date().toISOString(),
        actualizadoEn: new Date().toISOString(),
      };

      setTips((actuales) => {
        const existe = actuales.some((t) => t.id === guardado.id);
        const siguientes = existe
          ? actuales.map((t) => (t.id === guardado.id ? { ...t, ...guardado, creadoEn: t.creadoEn } : t))
          : [...actuales, guardado];
        return siguientes.sort((a, b) => a.orden - b.orden);
      });
      setFormulario(null);
    });
  }

  function alternarEstado(tip: TipNutricion) {
    const siguiente: EstadoTip = tip.estado === "publicada" ? "borrador" : "publicada";
    empezarTransicion(async () => {
      const resultado = await cambiarEstadoTipAction(tip.id, siguiente);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setTips((actuales) => actuales.map((t) => (t.id === tip.id ? { ...t, estado: siguiente } : t)));
    });
  }

  function eliminar(tip: TipNutricion) {
    empezarTransicion(async () => {
      const resultado = await eliminarTipAction(tip.id);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setTips((actuales) => actuales.filter((t) => t.id !== tip.id));
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <button
        type="button"
        onClick={abrirNuevo}
        className="glow-blue flex min-h-11 w-fit items-center gap-2 rounded-full bg-blue px-5 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5"
      >
        <Plus className="h-4 w-4" />
        Nuevo tip
      </button>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1"><X className="h-4 w-4" /></button>
        </div>
      )}

      {grupos.length === 0 ? (
        <p className="rounded-lg border border-surface-high p-10 text-center text-sm text-muted">Todavía no cargaste ningún tip.</p>
      ) : (
        <div className="flex flex-col gap-6">
          {grupos.map((grupo) => (
            <div key={grupo.categoria} className="flex flex-col gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wide text-blue-light">{grupo.categoria}</h2>
              <div className="flex flex-col gap-2">
                {grupo.tips.map((tip) => (
                  <article key={tip.id} className="flex items-start justify-between gap-3 rounded-lg border border-surface-high bg-surface p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-extrabold text-ink">{tip.titulo}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide ${tip.estado === "publicada" ? "bg-emerald-500/15 text-emerald-500" : "bg-surface-high text-muted"}`}>
                          {tip.estado === "publicada" ? "Publicada" : "Borrador"}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-body">{tip.contenido}</p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button type="button" onClick={() => alternarEstado(tip)} disabled={procesando} aria-label={tip.estado === "publicada" ? "Despublicar" : "Publicar"} className="flex h-9 w-9 items-center justify-center rounded-full border border-surface-high text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:pointer-events-none disabled:opacity-60">
                        {procesando ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className="text-xs font-bold" aria-hidden="true">{tip.estado === "publicada" ? "↓" : "↑"}</span>}
                      </button>
                      <button type="button" onClick={() => abrirEdicion(tip)} aria-label="Editar" className="flex h-9 w-9 items-center justify-center rounded-full border border-surface-high text-muted transition-colors hover:border-blue-light hover:text-blue-light">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => eliminar(tip)} aria-label="Eliminar" className="flex h-9 w-9 items-center justify-center rounded-full border border-surface-high text-muted transition-colors hover:border-danger hover:text-danger">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <HojaInferior abierto={formulario !== null} etiqueta={formulario?.id ? "Editar tip" : "Nuevo tip"} onCerrar={() => setFormulario(null)}>
        {formulario && (
          <form onSubmit={guardar} className="flex flex-col gap-4">
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
              {formulario.id ? "Editar tip" : "Nuevo tip"}
            </h2>

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Categoría
              <input value={formulario.categoria} onChange={(e) => setFormulario({ ...formulario, categoria: e.target.value })} placeholder="Ej. Hidratación" required className={`${CAMPO} normal-case tracking-normal`} />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Título
              <input value={formulario.titulo} onChange={(e) => setFormulario({ ...formulario, titulo: e.target.value })} placeholder="Ej. ¿Cuánta agua tomar?" required className={`${CAMPO} normal-case tracking-normal`} />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Contenido
              <textarea value={formulario.contenido} onChange={(e) => setFormulario({ ...formulario, contenido: e.target.value })} rows={4} required className={`${CAMPO} resize-y normal-case tracking-normal`} />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
              Orden
              <input type="number" min="0" value={formulario.orden} onChange={(e) => setFormulario({ ...formulario, orden: e.target.value })} className={`${CAMPO} normal-case tracking-normal`} />
            </label>

            <div className="grid grid-cols-2 gap-3">
              {(["borrador", "publicada"] as EstadoTip[]).map((valor) => (
                <button key={valor} type="button" aria-pressed={formulario.estado === valor} onClick={() => setFormulario({ ...formulario, estado: valor })} className={`min-h-12 rounded-md border px-4 text-sm font-bold capitalize transition-colors ${formulario.estado === valor ? "border-blue-light bg-blue-light/15 text-blue-light" : "border-surface-high bg-surface-high text-body hover:border-blue-light"}`}>
                  {valor}
                </button>
              ))}
            </div>

            <button type="submit" disabled={procesando} className="glow-blue mt-1 flex min-h-12 items-center justify-center gap-2 rounded-full bg-blue text-sm font-bold text-ink transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60">
              {procesando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {procesando ? "Guardando…" : "Guardar tip"}
            </button>
          </form>
        )}
      </HojaInferior>
    </div>
  );
}
```

- [ ] **Step 2: Implementar `page.tsx`**

```tsx
// app/admin/nutricion/tips/page.tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarTipsAdmin } from "@/lib/nutricion-tips";
import { PanelTips } from "./PanelTips";

export default async function AdminTipsPage() {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const tips = await listarTipsAdmin();

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-4">
          <Link href="/admin/nutricion" className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light">
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver
          </Link>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
            <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">Tips</h1>
            <p className="mt-2 text-body">Consejos cortos que ven los alumnos en la pestaña Contenido de Nutrición.</p>
          </div>
        </header>

        <PanelTips tipsIniciales={tips} />
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Agregar el botón "Tips" en `/admin/nutricion`**

En `app/admin/nutricion/page.tsx`, agregar el import de `Sparkles` (o reusar `Lightbulb` ya importado) y sumar un `Link` junto al de "Sugerencias":

```tsx
// app/admin/nutricion/page.tsx — reemplazar el bloque de imports y el div de acciones del header
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lightbulb, LogOut, Plus, Sparkles } from "lucide-react";
import { getAdminActual } from "@/lib/admin-auth";
import { listarCatalogosNutricion, listarRecetasAdmin } from "@/lib/nutricion";
import { contarSugerenciasPendientes } from "@/lib/nutricion-sugerencias";
import { logout } from "@/app/admin/login/actions";
import { PanelRecetas } from "./PanelRecetas";
```

Y dentro del `<div className="flex flex-col gap-2 sm:flex-row sm:self-end">`, agregar antes del link "Nueva receta":

```tsx
<Link href="/admin/nutricion/tips" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-surface-high px-5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light sm:w-fit">
  <Sparkles className="h-4 w-4" />
  Tips
</Link>
```

- [ ] **Step 4: Verificar tipos**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: sin errores.

- [ ] **Step 5: Commit**

```bash
git add app/admin/nutricion/tips/PanelTips.tsx app/admin/nutricion/tips/page.tsx app/admin/nutricion/page.tsx
git commit -m "Agregar panel admin para gestionar tips de nutricion"
```

---

### Task 7: Verificación manual end-to-end

**Files:** ninguno (solo verificación)

- [ ] **Step 1: Levantar el dev server**

Run: `npm run dev` (o el comando ya configurado del proyecto)

- [ ] **Step 2: Probar el flujo admin**

Loguearse en `/admin/login`, ir a `/admin/nutricion`, tocar "Tips", crear un tip con categoría "Hidratación" en estado "Publicada", crear un segundo tip con la misma categoría, y un tercero con categoría "Sueño". Verificar que aparecen agrupados en la lista, que el botón de publicar/despublicar cambia el badge, y que "Editar" precarga los datos correctos.

- [ ] **Step 3: Probar la vista del alumno**

Loguearse como alumno activo, ir a `/nutricion`, confirmar que la card "Tips" aparece entre IMC y la biblioteca de recetas, con las categorías agrupadas y cada tip colapsado hasta tocarlo.

- [ ] **Step 4: Confirmar que los borradores no se filtran**

Volver a `/admin/nutricion/tips`, despublicar uno de los tips publicados, y recargar `/nutricion` como alumno: ese tip ya no debe aparecer.

- [ ] **Step 5: Correr el resto de la suite de tests**

Run: `npx vitest run`
Expected: todos los tests existentes siguen pasando, más los 2 nuevos de `lib/tips.test.ts`.
