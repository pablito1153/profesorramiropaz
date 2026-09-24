# Suplementación Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar una cuarta sección a Nutrición, Suplementación, con tips propios y recetas propias, sin duplicar el sistema de recetas ni el de tips que ya existen.

**Architecture:** Las recetas de suplementación son filas de `nutricion_recetas` marcadas con un objetivo nuevo (`suplementacion`) vía la relación muchos-a-muchos que ya existe. Los tips son filas de `nutricion_tips` separadas por una columna `seccion` nueva. La tarjeta de la grilla sale sola de `nutricion_objetivos`; lo único a medida es una página propia en `/nutricion/suplementacion` que muestra las dos mitades juntas.

**Tech Stack:** Next.js App Router (Server Components + Server Actions), Supabase (Postgres + RLS), Tailwind v4, vitest.

**Spec:** `docs/superpowers/specs/2026-09-22-suplementacion-design.md`

## Global Constraints

- El slug del objetivo es exactamente `suplementacion` (sin tilde, minúscula). La columna `seccion` acepta exactamente `'contenido'` y `'suplementacion'`.
- Las migraciones se aplican primero contra la Supabase compartida vía MCP y **después** se versionan en `supabase/migrations/`.
- La base es la de producción: las dos migraciones son aditivas y no tocan datos existentes. No correr nada destructivo.
- Paleta de Nutrición (lado alumno): `verde` / `verde-light` para acentos, `celeste-light` para títulos de tips. El panel admin usa `blue` / `blue-light`. No introducir colores nuevos.
- Tono: las recomendaciones se encuadran en el suplemento, nunca en el cuerpo del alumno. Nada de dosis personalizadas ni promesas de resultado.
- Los textos visibles van en español rioplatense (voseo), como el resto de la app.

---

### Task 1: Migraciones

**Files:**
- Create: `supabase/migrations/20260922170000_agregar_seccion_a_nutricion_tips.sql`
- Create: `supabase/migrations/20260922170100_crear_objetivo_suplementacion.sql`

**Interfaces:**
- Consumes: nada.
- Produces: la columna `nutricion_tips.seccion` (`'contenido' | 'suplementacion'`, default `'contenido'`) y la fila de `nutricion_objetivos` con slug `suplementacion`.

- [ ] **Step 1: Aplicar la columna `seccion` a la base real vía MCP**

Usar la herramienta MCP `apply_migration` con nombre `agregar_seccion_a_nutricion_tips` y este SQL:

```sql
alter table public.nutricion_tips
  add column seccion text not null default 'contenido'
  check (seccion in ('contenido', 'suplementacion'));

drop index if exists nutricion_tips_estado_orden_idx;

create index nutricion_tips_seccion_estado_orden_idx
  on public.nutricion_tips (seccion, estado, orden);
```

- [ ] **Step 2: Aplicar el objetivo nuevo vía MCP**

Usar `apply_migration` con nombre `crear_objetivo_suplementacion` y este SQL:

```sql
insert into public.nutricion_objetivos (slug, nombre, descripcion, orden)
values (
  'suplementacion',
  'Suplementación',
  'Qué son los suplementos más comunes, cómo se usan y recetas para aprovecharlos.',
  5
);
```

- [ ] **Step 3: Verificar que quedó bien**

Correr con `execute_sql`:

```sql
select seccion, count(*) from public.nutricion_tips group by seccion;
select slug, nombre, orden from public.nutricion_objetivos order by orden;
```

Esperado: los 10 tips existentes en `contenido` y ninguno en `suplementacion`; cuatro objetivos, con `suplementacion` en orden 5.

- [ ] **Step 4: Versionar las dos migraciones en el repo**

Crear los dos archivos en `supabase/migrations/` con exactamente el mismo SQL de los pasos 1 y 2.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260922170000_agregar_seccion_a_nutricion_tips.sql supabase/migrations/20260922170100_crear_objetivo_suplementacion.sql
git commit -m "Agregar seccion a tips y objetivo de suplementacion"
```

---

### Task 2: Sección de tips en la capa de datos

**Files:**
- Modify: `lib/tips.ts`
- Modify: `lib/tips.test.ts`
- Modify: `lib/nutricion-tips.ts`
- Modify: `app/nutricion/page.tsx` (la llamada a `listarTipsPublicados`)
- Modify: `app/admin/nutricion/tips/page.tsx` (la llamada a `listarTipsAdmin`)

**Interfaces:**
- Consumes: la columna `seccion` de la Task 1.
- Produces: `SECCIONES_TIP`, el tipo `SeccionTip` y `esSeccionTip(valor: unknown): valor is SeccionTip` desde `lib/tips.ts`; `listarTipsPublicados(seccion: SeccionTip)` y `listarTipsAdmin(seccion: SeccionTip)` desde `lib/nutricion-tips.ts`; el campo `seccion: SeccionTip` dentro de `TipNutricion`.

- [ ] **Step 1: Escribir el test que falla**

En `lib/tips.test.ts`, cambiar la primera línea del import por:

```ts
import { agruparTipsPorCategoria, esSeccionTip } from "./tips";
```

Y agregar al final del archivo:

```ts
describe("esSeccionTip", () => {
  it("acepta las dos secciones reales", () => {
    expect(esSeccionTip("contenido")).toBe(true);
    expect(esSeccionTip("suplementacion")).toBe(true);
  });

  it("rechaza el nombre escrito como lo ve el usuario", () => {
    expect(esSeccionTip("Suplementación")).toBe(false);
    expect(esSeccionTip("Contenido")).toBe(false);
  });

  it("rechaza lo que no es una sección", () => {
    expect(esSeccionTip("")).toBe(false);
    expect(esSeccionTip(undefined)).toBe(false);
    expect(esSeccionTip(null)).toBe(false);
    expect(esSeccionTip(5)).toBe(false);
  });
});
```

- [ ] **Step 2: Correr el test para confirmar que falla**

Run: `npx vitest run lib/tips.test.ts`
Expected: FAIL — `esSeccionTip is not a function` o error de import.

- [ ] **Step 3: Implementar en `lib/tips.ts`**

Agregar arriba de `agruparTipsPorCategoria`:

```ts
/**
 * Las dos secciones de Nutrición que tienen tips propios. Vive acá y no en
 * lib/nutricion-tips.ts para poder importarlo desde componentes cliente: ese
 * archivo es `server-only`. Los valores son exactamente los del check
 * constraint de la columna `nutricion_tips.seccion`.
 */
export const SECCIONES_TIP = ["contenido", "suplementacion"] as const;

export type SeccionTip = (typeof SECCIONES_TIP)[number];

/** Valida lo que llega de un FormData o de un query string antes de tocar la base. */
export function esSeccionTip(valor: unknown): valor is SeccionTip {
  return typeof valor === "string" && (SECCIONES_TIP as readonly string[]).includes(valor);
}
```

- [ ] **Step 4: Correr el test para confirmar que pasa**

Run: `npx vitest run lib/tips.test.ts`
Expected: PASS.

- [ ] **Step 5: Sumar la sección a la capa de datos**

En `lib/nutricion-tips.ts`:

1. Agregar el import de tipo, debajo del import de `createClient`:

```ts
import type { SeccionTip } from "./tips";
```

2. Agregar `seccion: SeccionTip;` al tipo `TipNutricion` y `seccion: SeccionTip;` al tipo `FilaTip`, en los dos casos como primer campo después de `id`.

3. Cambiar `COLUMNAS`:

```ts
const COLUMNAS = "id, seccion, categoria, titulo, contenido, orden, estado, created_at, updated_at";
```

4. Agregar `seccion: fila.seccion,` dentro de `mapear`, después de `id: fila.id,`.

5. Reemplazar las dos funciones de listado por estas:

```ts
/** Tips visibles para alumnos: solo publicados de esa sección, ordenados por `orden` (ese orden también define el orden de las categorías agrupadas — ver lib/tips.ts). */
export async function listarTipsPublicados(seccion: SeccionTip): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_tips")
    .select(COLUMNAS)
    .eq("seccion", seccion)
    .eq("estado", "publicada")
    .order("orden");
  if (error) errorConsulta("los tips", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}

/** Todos los tips de una sección (borrador y publicada) para el panel admin. */
export async function listarTipsAdmin(seccion: SeccionTip): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_tips")
    .select(COLUMNAS)
    .eq("seccion", seccion)
    .order("orden");
  if (error) errorConsulta("los tips del administrador", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}
```

- [ ] **Step 6: Actualizar los dos llamadores existentes**

En `app/nutricion/page.tsx`, dentro del `Promise.all`, cambiar `listarTipsPublicados(),` por `listarTipsPublicados("contenido"),`.

En `app/admin/nutricion/tips/page.tsx`, cambiar `const tips = await listarTipsAdmin();` por `const tips = await listarTipsAdmin("contenido");`. El selector de sección del panel llega en la Task 5; por ahora el admin sigue viendo Contenido, que es exactamente lo que veía antes.

- [ ] **Step 7: Verificar tipos y tests**

Run: `npx tsc --noEmit && npm test`
Expected: sin errores de tipo; toda la suite en verde.

- [ ] **Step 8: Commit**

```bash
git add lib/tips.ts lib/tips.test.ts lib/nutricion-tips.ts app/nutricion/page.tsx app/admin/nutricion/tips/page.tsx
git commit -m "Separar los tips por seccion en la capa de datos"
```

---

### Task 3: Página pública de Suplementación

**Files:**
- Create: `components/nutricion/TipDesplegable.tsx`
- Modify: `components/nutricion/TipsNutricion.tsx`
- Create: `components/nutricion/ListaTipsSuplementacion.tsx`
- Create: `app/nutricion/suplementacion/page.tsx`

**Interfaces:**
- Consumes: `listarTipsPublicados("suplementacion")` y el campo `seccion` de la Task 2; `agruparTipsPorCategoria` de `lib/tips.ts`; `ExploradorRecetas` de `app/nutricion/ExploradorRecetas.tsx`, cuyas props son `{ recetas: RecetaNutricion[]; categorias: CategoriaNutricion[]; conBusqueda?: boolean }`; `listarRecetasPublicadas(objetivoId?: string)` y `listarCatalogosNutricion()` de `lib/nutricion.ts`.
- Produces: la ruta `/nutricion/suplementacion`; `TipDesplegable` con props `{ titulo: string; contenido: string }`; `ListaTipsSuplementacion` con props `{ tips: TipNutricion[] }`.

- [ ] **Step 1: Extraer `TipDesplegable` a su propio archivo**

Hoy `TipDesplegable` es una función privada al final de `components/nutricion/TipsNutricion.tsx`. La página nueva necesita el mismo acordeón por tip, así que se mueve tal cual en vez de duplicarlo.

Crear `components/nutricion/TipDesplegable.tsx`:

```tsx
"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";

/**
 * Un tip suelto: título siempre visible, contenido detrás de un click. Lo usan
 * la card de Contenido (`TipsNutricion`) y la página de Suplementación
 * (`ListaTipsSuplementacion`).
 */
export function TipDesplegable({ titulo, contenido }: { titulo: string; contenido: string }) {
  const [abierto, setAbierto] = useState(false);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  return (
    <section className="rounded-lg bg-surface-high px-4 py-3">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="flex w-full items-center justify-between gap-3 rounded-sm text-left text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span>{titulo}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <p className="pt-2 text-sm text-body">{contenido}</p>
        </div>
      )}
    </section>
  );
}
```

En `components/nutricion/TipsNutricion.tsx`: borrar la función `TipDesplegable` del final del archivo (las últimas ~28 líneas) y agregar el import:

```tsx
import { TipDesplegable } from "@/components/nutricion/TipDesplegable";
```

Los imports de `useId`, `useState`, `ChevronDown` y `useAnimacionDespliegue` **siguen usándose** por la card plegable de afuera, así que no se tocan.

- [ ] **Step 2: Crear `ListaTipsSuplementacion`**

Crear `components/nutricion/ListaTipsSuplementacion.tsx`:

```tsx
import { Lightbulb } from "lucide-react";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";
import { TipDesplegable } from "@/components/nutricion/TipDesplegable";

/**
 * Tips de la página de Suplementación. A diferencia de `TipsNutricion`, acá los
 * grupos no viven detrás de un acordeón cerrado: en Contenido los tips compiten
 * con el IMC y las recetas, pero en esta página son el contenido principal y
 * esconderlos sería enterrarlos. Cada tip suelto sigue siendo desplegable, que
 * es lo que mantiene escaneable una lista larga de suplementos.
 */
export function ListaTipsSuplementacion({ tips }: { tips: TipNutricion[] }) {
  const grupos = agruparTipsPorCategoria(tips);

  if (tips.length === 0) return null;

  return (
    <section className="flex flex-col gap-5">
      {grupos.map((grupo) => (
        <div key={grupo.categoria} className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-celeste-light">
            <Lightbulb className="h-3.5 w-3.5" />
            {grupo.categoria}
          </h2>
          <div className="flex flex-col gap-2">
            {grupo.tips.map((tip) => (
              <TipDesplegable key={tip.id} titulo={tip.titulo} contenido={tip.contenido} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
```

- [ ] **Step 3: Crear la página**

Crear `app/nutricion/suplementacion/page.tsx`:

```tsx
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { listarCatalogosNutricion, listarRecetasPublicadas } from "@/lib/nutricion";
import { listarTipsPublicados } from "@/lib/nutricion-tips";
import { DisclaimerNutricion } from "@/components/nutricion/DisclaimerNutricion";
import { ListaTipsSuplementacion } from "@/components/nutricion/ListaTipsSuplementacion";
import { ExploradorRecetas } from "../ExploradorRecetas";

export default async function SuplementacionPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const catalogos = await listarCatalogosNutricion();
  const objetivo = catalogos.objetivos.find((item) => item.slug === "suplementacion");
  if (!objetivo) notFound();

  const [recetas, tips] = await Promise.all([
    listarRecetasPublicadas(objetivo.id),
    listarTipsPublicados("suplementacion"),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-7 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-3 pr-12 lg:pr-0">
        <Link
          href="/nutricion"
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-verde-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Nutrición
        </Link>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Sección</p>
          <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
            {objetivo.nombre}
          </h1>
        </div>
        <p className="text-body">{objetivo.descripcion}</p>
      </header>

      <ListaTipsSuplementacion tips={tips} />

      {recetas.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-extrabold text-ink">Recetas con suplementos</h2>
          <ExploradorRecetas recetas={recetas} categorias={catalogos.categorias} />
        </section>
      )}

      <DisclaimerNutricion />
    </main>
  );
}
```

- [ ] **Step 4: Verificar tipos y tests**

Run: `npx tsc --noEmit && npm test`
Expected: sin errores; suite en verde.

- [ ] **Step 5: Commit**

```bash
git add components/nutricion/TipDesplegable.tsx components/nutricion/TipsNutricion.tsx components/nutricion/ListaTipsSuplementacion.tsx app/nutricion/suplementacion/page.tsx
git commit -m "Agregar la pagina de Suplementacion"
```

---

### Task 4: Tarjeta en la grilla y redirect

**Files:**
- Modify: `app/nutricion/BibliotecaNutricion.tsx` (imports, los tres mapas por slug, el `href` de la tarjeta y el `<h2>` de la sección)
- Modify: `app/nutricion/objetivos/[slug]/page.tsx`
- Asset: `public/objetivos/suplementacion.webp` (ya está en el árbol, 960×640, todavía sin trackear)

**Interfaces:**
- Consumes: la fila `suplementacion` de `nutricion_objetivos` (Task 1) y la ruta `/nutricion/suplementacion` (Task 3).
- Produces: nada que consuman tareas posteriores.

- [ ] **Step 1: Agregar el ícono, la descripción y la foto**

En `app/nutricion/BibliotecaNutricion.tsx`:

1. Sumar `PillBottle` al import de `lucide-react`, respetando el orden alfabético que ya tiene ese import (queda entre `Info` y `Search`).
2. Dejar los tres mapas así:

```ts
const ICONOS: Record<string, LucideIcon> = {
  "bajar-de-peso": Dumbbell,
  "ganar-masa-muscular": BicepsFlexed,
  mantenimiento: Heart,
  suplementacion: PillBottle,
};

const DESCRIPCIONES: Record<string, string> = {
  "bajar-de-peso": "Comidas livianas, saciantes y nutritivas.",
  "ganar-masa-muscular": "Más proteína, más energía, mejores resultados.",
  mantenimiento: "Salud, energía y buenos hábitos a largo plazo.",
  suplementacion: "Qué es cada suplemento y recetas para aprovecharlos.",
};

const IMAGENES: Record<string, string> = {
  "bajar-de-peso": "/objetivos/bajar-de-peso.webp",
  "ganar-masa-muscular": "/objetivos/ganar-masa-muscular.webp",
  mantenimiento: "/objetivos/mantenimiento.webp",
  suplementacion: "/objetivos/suplementacion.webp",
};
```

- [ ] **Step 2: Mandar la tarjeta a su página propia**

Dentro del `.map()` de objetivos, reemplazar la línea del `href`:

```tsx
href={`/nutricion/objetivos/${objetivo.slug}`}
```

por:

```tsx
href={objetivo.slug === "suplementacion" ? "/nutricion/suplementacion" : `/nutricion/objetivos/${objetivo.slug}`}
```

- [ ] **Step 3: Corregir el título de la sección**

En la misma pantalla, reemplazar:

```tsx
<h2 className="mt-1 text-lg font-extrabold text-ink">¿Qué objetivo querés acompañar?</h2>
```

por:

```tsx
<h2 className="mt-1 text-lg font-extrabold text-ink">¿Por dónde querés empezar?</h2>
```

El eyebrow "Elegí tu enfoque" queda igual. El título viejo dejó de describir la grilla: suplementación no es un objetivo.

- [ ] **Step 4: Redirigir la ruta vieja del objetivo**

En `app/nutricion/objetivos/[slug]/page.tsx`, justo después de `const { slug } = await params;`, agregar:

```tsx
  // La página propia de Suplementación muestra tips además de recetas, así que
  // es la única puerta: los chips de objetivo del detalle de receta linkean acá.
  if (slug === "suplementacion") redirect("/nutricion/suplementacion");
```

`redirect` ya viene importado en ese archivo, no hace falta tocar los imports.

- [ ] **Step 5: Verificar tipos y lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: sin errores.

- [ ] **Step 6: Commit**

```bash
git add app/nutricion/BibliotecaNutricion.tsx "app/nutricion/objetivos/[slug]/page.tsx" public/objetivos/suplementacion.webp
git commit -m "Agregar la tarjeta de Suplementacion a la grilla"
```

---

### Task 5: Selector de sección en el panel admin

**Files:**
- Modify: `app/admin/nutricion/tips/actions.ts`
- Modify: `app/admin/nutricion/tips/page.tsx`
- Modify: `app/admin/nutricion/tips/PanelTips.tsx` (incluye corregir el `seccion: "contenido"` que la Task 2 dejó hardcodeado en el optimistic-update)

**Interfaces:**
- Consumes: `SECCIONES_TIP`, `SeccionTip` y `esSeccionTip` de `lib/tips.ts`; `listarTipsAdmin(seccion)` de la Task 2.
- Produces: nada que consuman tareas posteriores.

- [ ] **Step 1: Aceptar la sección en la server action**

En `app/admin/nutricion/tips/actions.ts`:

1. Agregar el import:

```ts
import { esSeccionTip } from "@/lib/tips";
```

2. Dentro de `guardarTipAction`, después de `const orden = Number(formData.get("orden") ?? 0);`, agregar:

```ts
  const seccion = formData.get("seccion");
  if (!esSeccionTip(seccion)) return { ok: false, error: "La sección no es válida." };
```

3. Cambiar la línea de `datos`:

```ts
  const datos = { seccion, categoria, titulo, contenido, estado, orden };
```

4. Agregar la ruta nueva a `revalidarTips`:

```ts
function revalidarTips() {
  revalidatePath("/admin/nutricion/tips");
  revalidatePath("/nutricion");
  revalidatePath("/nutricion/suplementacion");
}
```

- [ ] **Step 2: Elegir la sección desde la página del admin**

En `app/admin/nutricion/tips/page.tsx`:

1. Agregar el import:

```ts
import { esSeccionTip, type SeccionTip } from "@/lib/tips";
```

2. Cambiar la firma y las primeras líneas de la función por:

```tsx
export default async function AdminTipsPage({ searchParams }: { searchParams: Promise<{ seccion?: string }> }) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");

  const { seccion: seccionCruda } = await searchParams;
  const seccion: SeccionTip = esSeccionTip(seccionCruda) ? seccionCruda : "contenido";
  const tips = await listarTipsAdmin(seccion);
```

El tipo de `searchParams` va escrito a mano, que es como lo tipan las otras páginas del admin que leen query string (`app/admin/finanzas/page.tsx`, `app/admin/entrenamientos/plantillas/editor/page.tsx`), no con `PageProps`.

3. Cambiar el párrafo del header, que hoy nombra solo la pestaña Contenido y quedaría mintiendo al pararse en la otra sección:

```tsx
            <p className="mt-2 text-body">Consejos cortos que ven los alumnos en Nutrición.</p>
```

4. Pasarle la sección al panel:

```tsx
        <PanelTips tipsIniciales={tips} seccion={seccion} />
```

- [ ] **Step 3: Dibujar el selector y mandar la sección en el form**

En `app/admin/nutricion/tips/PanelTips.tsx`:

1. Agregar los imports:

```tsx
import Link from "next/link";
import type { SeccionTip } from "@/lib/tips";
```

2. Cambiar la firma del componente:

```tsx
export function PanelTips({ tipsIniciales, seccion }: { tipsIniciales: TipNutricion[]; seccion: SeccionTip }) {
```

3. Dentro de `guardar`, junto a los otros `datos.set(...)`, agregar:

```ts
    datos.set("seccion", seccion);
```

3b. **Corregir el literal que dejó la Task 2.** En el optimistic-update que arma un `TipNutricion` a mano tras guardar (alrededor de `app/admin/nutricion/tips/PanelTips.tsx:71`), la Task 2 tuvo que poner `seccion: "contenido"` hardcodeado para que compilara, porque hasta ahora el panel solo mostraba esa sección. Ahora que el componente recibe la prop, reemplazarlo por:

```ts
        seccion,
```

Sin este cambio, un tip creado desde la pestaña Suplementación aparecería como de Contenido en el estado local hasta recargar la página.

4. El `return` del componente arranca con `<div className="flex flex-col gap-5">`. Agregar el selector adentro, como primer hijo, antes de lo que ya había:

```tsx
      <div className="flex gap-2">
        {([
          { valor: "contenido", etiqueta: "Contenido" },
          { valor: "suplementacion", etiqueta: "Suplementación" },
        ] as const).map((opcion) => (
          <Link
            key={opcion.valor}
            href={`/admin/nutricion/tips?seccion=${opcion.valor}`}
            aria-current={seccion === opcion.valor ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
              seccion === opcion.valor
                ? "bg-blue text-ink"
                : "border border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
            }`}
          >
            {opcion.etiqueta}
          </Link>
        ))}
      </div>
```

5. Nota para quien implemente: `tipsIniciales` ahora trae solo los tips de una sección, y `PanelTips` guarda esa lista en estado. Al cambiar de sección se navega a otra URL, así que el componente se vuelve a montar con la lista correcta — no hace falta sincronizar el estado a mano.

- [ ] **Step 4: Verificar tipos, lint y tests**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: sin errores; suite en verde.

- [ ] **Step 5: Commit**

```bash
git add app/admin/nutricion/tips/actions.ts app/admin/nutricion/tips/PanelTips.tsx app/admin/nutricion/tips/page.tsx
git commit -m "Elegir la seccion de tips desde el panel admin"
```

---

### Task 6: Verificación manual end-to-end

**Files:** ninguno.

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: la confirmación de que la sección funciona de punta a punta.

- [ ] **Step 1: Levantar el dev server**

Run: `npm run dev`

Si un color o una clase nueva no aparece pese a que el código está bien, borrar `.next` y reiniciar: es caché de Turbopack, no un bug.

- [ ] **Step 2: Cargar un tip de suplementación desde el admin**

Entrar a `/admin/nutricion/tips`, cambiar el selector a "Suplementación", crear un tip (categoría "Creatina", por ejemplo) y publicarlo. Confirmar que al volver a "Contenido" ese tip no aparece, y que los 10 tips viejos siguen ahí.

- [ ] **Step 3: Marcar una receta como de suplementación**

Entrar a `/admin/nutricion`, editar una receta existente, tildar "Suplementación" en Objetivos y guardar.

- [ ] **Step 4: Ver la sección como alumno**

Entrar a `/nutricion`. Confirmar que la grilla muestra cuatro tarjetas en 2×2, que la de Suplementación tiene su foto y su ícono, y que el título de la sección dice "¿Por dónde querés empezar?". Entrar a la tarjeta y confirmar que aparecen el tip publicado y la receta marcada.

- [ ] **Step 5: Confirmar que no se filtran borradores ni se rompió nada**

Crear un tip de suplementación en borrador y confirmar que NO aparece en `/nutricion/suplementacion`. Entrar a `/nutricion/objetivos/suplementacion` a mano y confirmar que redirige a la página nueva. Confirmar que la receta marcada sigue apareciendo en el buscador general y en `/nutricion/todas`, que es el comportamiento buscado.

- [ ] **Step 6: Correr la suite completa**

Run: `npm test && npx tsc --noEmit && npm run lint`
Expected: todo en verde.
