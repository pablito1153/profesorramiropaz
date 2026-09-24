# Ingredientes con cantidades — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada ingrediente de receta tenga cantidad + unidad opcionales y que Mis comidas muestre la lista sumada de ingredientes del día / semana / mes.

**Architecture:** Dos columnas nuevas en `nutricion_ingredientes` y una función `guardar_nutricion_receta` que acepta ingredientes como texto (formato viejo) u objeto. Toda la lógica de unidades, parseo y suma vive en dos módulos puros de `lib/` con tests; la UI (admin, página de receta, hoja de Mis comidas) sólo los consume. La lista se arma en el cliente con las recetas completas que la página ya trae — sin consultas nuevas.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind v4, Supabase (Postgres + RLS), Vitest.

**Spec:** `docs/superpowers/specs/2026-09-23-ingredientes-con-cantidades-design.md`

## Global Constraints

- Cantidades siempre para 1 porción; una comida planificada = 1 porción.
- Códigos de unidad exactos: `g`, `kg`, `ml`, `l`, `unidad`, `cda`, `cdita`, `taza`, `pizca`, `a_gusto`.
- `a_gusto` nunca lleva cantidad; toda otra unidad lleva cantidad > 0; cantidad sin unidad es inválida; ni cantidad ni unidad es válido.
- La firma de `guardar_nutricion_receta` no cambia (13 parámetros, `p_ingredientes jsonb`).
- Números en es-AR con hasta 2 decimales.
- `.env.local` apunta a la Supabase de producción: la migración se prueba en una transacción con `rollback` y se aplica recién con OK explícito del usuario.
- Copy en español rioplatense, sin tono prescriptivo sobre el cuerpo del alumno.

## Review Focus

1. Admin escribe "0,5" (coma) en cantidad → se guarda 0.5, no se rechaza. (Task 2, test de `leerIngredientesFormulario`)
2. Receta despublicada después de planificarla → la lista no explota y la cuenta como "no disponible". (Task 3)
3. Mismo ingrediente escrito "Aceite de oliva" / "aceite de  oliva " en dos recetas → una sola fila. (Task 3)
4. Suma de decimales (0,1 + 0,2 taza) → "0,3 tazas", no "0,30000000000000004". (Task 3)
5. Código viejo en producción manda `["Sal"]` a la función nueva → guarda sin cantidad. (Task 1, prueba SQL)

---

### Task 1: Migración

**Files:**
- Create: `supabase/migrations/20260923040216_agregar_cantidad_a_ingredientes.sql`

**Interfaces:**
- Produces: columnas `nutricion_ingredientes.cantidad numeric(10,2) null`, `nutricion_ingredientes.unidad text null`; `guardar_nutricion_receta` acepta en `p_ingredientes` elementos string u objeto `{nombre, cantidad, unidad}`.

- [ ] **Step 1:** Escribir la migración: `alter table` con los dos checks de columna y `nutricion_ingredientes_cantidad_consistente`; `create or replace function public.guardar_nutricion_receta` con el mismo cuerpo que `20260914160255_agregar_video_url_a_recetas.sql`, cambiando sólo el insert de ingredientes para leer `jsonb_typeof(value)` (string → nombre; object → `nombre`, `cantidad`, `unidad`), descartar nombres vacíos y numerar con `row_number()`.
- [ ] **Step 2:** Probarla contra producción dentro de `begin; … rollback;` (una sola llamada `execute_sql`): aplicar el SQL, insertar una receta de prueba con `["Sal", {"nombre":"Avena","cantidad":40,"unidad":"g"}, {"nombre":"Pimienta","unidad":"a_gusto"}]` saltando el chequeo de admin (setear el rol/claim de un admin real o llamar el insert directo), verificar las filas y que `{"nombre":"X","cantidad":1}` (sin unidad) falle por el check. Nada queda escrito.
- [ ] **Step 3:** Pedir OK al usuario y aplicar con `apply_migration`. Verificar con `select column_name from information_schema.columns where table_name='nutricion_ingredientes'`.

### Task 2: `lib/ingredientes.ts` — unidades, formato y parseo del formulario

**Files:**
- Create: `lib/ingredientes.ts`, `lib/ingredientes.test.ts`

**Interfaces:**
- Produces:
  - `type UnidadIngrediente = "g" | "kg" | "ml" | "l" | "unidad" | "cda" | "cdita" | "taza" | "pizca" | "a_gusto"`
  - `const UNIDADES: { codigo: UnidadIngrediente; etiqueta: string }[]` (orden del `<select>`)
  - `type IngredienteReceta = { id: string; nombre: string; orden: number; cantidad: number | null; unidad: UnidadIngrediente | null }`
  - `type IngredienteGuardable = { nombre: string; cantidad: number | null; unidad: UnidadIngrediente | null }`
  - `function formatearNumero(n: number): string` → "0,5", "1.250" no: sin separador de miles ("1250"), máximo 2 decimales
  - `function textoCantidad(cantidad: number | null, unidad: UnidadIngrediente | null): string | null` → "200 g", "2 unid.", "1 cda.", "2 tazas", "1 pizca", "a gusto", `null` si no hay nada
  - `function leerIngredientesFormulario(valor: unknown): { ok: true; ingredientes: IngredienteGuardable[] } | { ok: false; error: string }` — recibe el array que manda el form (`{nombre, cantidad: string, unidad: string}` o strings sueltos); cantidad acepta coma; filas totalmente vacías se descartan
  - `function esUnidad(valor: unknown): valor is UnidadIngrediente`

- [ ] **Step 1: Tests que fallan** (`lib/ingredientes.test.ts`):

```ts
import { describe, expect, it } from "vitest";
import { formatearNumero, leerIngredientesFormulario, textoCantidad } from "./ingredientes";

describe("formatearNumero", () => {
  it("usa coma decimal y hasta 2 decimales", () => {
    expect(formatearNumero(0.5)).toBe("0,5");
    expect(formatearNumero(1 / 3)).toBe("0,33");
    expect(formatearNumero(1250)).toBe("1250");
  });
});

describe("textoCantidad", () => {
  it("arma cantidad + unidad", () => {
    expect(textoCantidad(200, "g")).toBe("200 g");
    expect(textoCantidad(2, "unidad")).toBe("2 unid.");
    expect(textoCantidad(1, "taza")).toBe("1 taza");
    expect(textoCantidad(2, "taza")).toBe("2 tazas");
    expect(textoCantidad(1.5, "cda")).toBe("1,5 cda.");
  });
  it("a gusto no lleva número y sin datos devuelve null", () => {
    expect(textoCantidad(null, "a_gusto")).toBe("a gusto");
    expect(textoCantidad(null, null)).toBeNull();
  });
});

describe("leerIngredientesFormulario", () => {
  it("acepta coma decimal y descarta filas vacías", () => {
    expect(
      leerIngredientesFormulario([
        { nombre: " Avena ", cantidad: "0,5", unidad: "taza" },
        { nombre: "", cantidad: "", unidad: "" },
        { nombre: "Sal", cantidad: "", unidad: "a_gusto" },
        { nombre: "Pechuga", cantidad: "", unidad: "" },
      ]),
    ).toEqual({
      ok: true,
      ingredientes: [
        { nombre: "Avena", cantidad: 0.5, unidad: "taza" },
        { nombre: "Sal", cantidad: null, unidad: "a_gusto" },
        { nombre: "Pechuga", cantidad: null, unidad: null },
      ],
    });
  });
  it("sigue aceptando strings sueltos (sugerencias, formato viejo)", () => {
    expect(leerIngredientesFormulario(["Huevo"])).toEqual({
      ok: true,
      ingredientes: [{ nombre: "Huevo", cantidad: null, unidad: null }],
    });
  });
  it("a gusto ignora la cantidad", () => {
    expect(leerIngredientesFormulario([{ nombre: "Sal", cantidad: "3", unidad: "a_gusto" }])).toEqual({
      ok: true,
      ingredientes: [{ nombre: "Sal", cantidad: null, unidad: "a_gusto" }],
    });
  });
  it("rechaza cantidad sin unidad, unidad sin cantidad, cantidad inválida y fila sin nombre", () => {
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "40", unidad: "" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "-2", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "abc", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "", cantidad: "40", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "1", unidad: "puñado" }]).ok).toBe(false);
  });
});
```

- [ ] **Step 2:** `npx vitest run lib/ingredientes.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `lib/ingredientes.ts` (sin `server-only`: lo usan cliente y servidor). Redondeo a 2 decimales con `Math.round(n * 100) / 100` antes de formatear; `toLocaleString("es-AR", { maximumFractionDigits: 2, useGrouping: false })`. Cantidad válida: finita, > 0, ≤ 99 999 999 (entra en `numeric(10,2)`). Los mensajes de error nombran el ingrediente o la fila ("Falta la unidad de Avena.", "El ingrediente 3 no tiene nombre.").
- [ ] **Step 4:** Tests en verde.

### Task 3: `lib/lista-ingredientes.ts` — suma de la lista

**Files:**
- Create: `lib/lista-ingredientes.ts`, `lib/lista-ingredientes.test.ts`

**Interfaces:**
- Consumes: `IngredienteReceta`, `formatearNumero`, `textoCantidad` (Task 2); `normalizarTexto` (`lib/texto.ts`).
- Produces:
  - `type RecetaConIngredientes = { id: string; nombre: string; ingredientes: IngredienteReceta[] }`
  - `type ItemListaIngredientes = { clave: string; nombre: string; cantidad: string | null; comidas: number; recetas: string[] }`
  - `function juntarIngredientes(recetaIds: (string | null)[], recetasPorId: Map<string, RecetaConIngredientes>): { items: ItemListaIngredientes[]; comidasSinReceta: number }` — un id por comida planificada; items ordenados alfabéticamente (`localeCompare("es")`).

- [ ] **Step 1: Tests que fallan:**

```ts
import { describe, expect, it } from "vitest";
import type { IngredienteReceta } from "./ingredientes";
import { juntarIngredientes, type RecetaConIngredientes } from "./lista-ingredientes";

let n = 0;
const ing = (nombre: string, cantidad: number | null = null, unidad: IngredienteReceta["unidad"] = null): IngredienteReceta =>
  ({ id: `i${n++}`, nombre, orden: n, cantidad, unidad });
const receta = (id: string, nombre: string, ingredientes: IngredienteReceta[]): RecetaConIngredientes => ({ id, nombre, ingredientes });
const mapa = (...recetas: RecetaConIngredientes[]) => new Map(recetas.map((r) => [r.id, r]));

describe("juntarIngredientes", () => {
  it("suma una receta repetida como dos porciones", () => {
    const { items } = juntarIngredientes(["a", "a"], mapa(receta("a", "Pollo con arroz", [ing("Pechuga de pollo", 150, "g")])));
    expect(items).toEqual([{ clave: "pechuga de pollo", nombre: "Pechuga de pollo", cantidad: "300 g", comidas: 2, recetas: ["Pollo con arroz"] }]);
  });
  it("junta nombres con distinta mayúscula, tilde o espacios y pasa a kg desde 1000 g", () => {
    const { items } = juntarIngredientes(["a", "b"], mapa(
      receta("a", "A", [ing("Limón", 300, "g")]),
      receta("b", "B", [ing(" limon ", 0.8, "kg")]),
    ));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ nombre: "Limón", cantidad: "1,1 kg", comidas: 2, recetas: ["A", "B"] });
  });
  it("muestra juntas unidades incompatibles, a gusto y sin cantidad", () => {
    const { items } = juntarIngredientes(["a", "b", "c", "d"], mapa(
      receta("a", "A", [ing("Avena", 40, "g")]),
      receta("b", "B", [ing("Avena", 1, "taza")]),
      receta("c", "C", [ing("Avena", null, "a_gusto")]),
      receta("d", "D", [ing("Avena")]),
    ));
    expect(items[0].cantidad).toBe("40 g + 1 taza + a gusto + sin cantidad");
  });
  it("sin ninguna cantidad devuelve null y redondea bien los decimales", () => {
    const { items } = juntarIngredientes(["a", "b"], mapa(
      receta("a", "A", [ing("Sal"), ing("Leche", 0.1, "taza")]),
      receta("b", "B", [ing("Leche", 0.2, "taza")]),
    ));
    expect(items.find((i) => i.nombre === "Sal")?.cantidad).toBeNull();
    expect(items.find((i) => i.nombre === "Leche")?.cantidad).toBe("0,3 tazas");
  });
  it("cuenta aparte las comidas cuya receta ya no está y ordena alfabéticamente", () => {
    const res = juntarIngredientes(["x", null, "a"], mapa(receta("a", "A", [ing("Tomate"), ing("Arroz", 60, "g")])));
    expect(res.comidasSinReceta).toBe(2);
    expect(res.items.map((i) => i.nombre)).toEqual(["Arroz", "Tomate"]);
  });
});
```

- [ ] **Step 2:** Correr → FAIL.
- [ ] **Step 3:** Implementar. Clave = `normalizarTexto(nombre).trim().replace(/\s+/g, " ")`. Acumular por clave: `masaG`, `volumenMl`, `otras: Map<"unidad"|"cda"|"cdita"|"taza"|"pizca", number>`, `aGusto`, `sinCantidad`, `comidas`, `recetas: Set`. Un ingrediente que aparece dos veces en la misma receta suma dos veces pero cuenta una sola comida. Partes en este orden: masa, volumen, unidad, cda, cdita, taza, pizca, "a gusto", "sin cantidad" (esta última sólo si hay al menos otra parte). Masa ≥ 1000 → `textoCantidad(masa/1000, "kg")`, si no `"g"`; idem volumen con l/ml.
- [ ] **Step 4:** Tests en verde.

### Task 4: Lectura + página de receta

**Files:**
- Modify: `lib/nutricion.ts` (`SELECT_RECETA`, tipo `FilaReceta`, tipo `RecetaNutricion.ingredientes`, mapeo)
- Modify: `app/nutricion/recetas/[slug]/page.tsx` (lista de ingredientes)

**Interfaces:**
- Consumes: `IngredienteReceta`, `esUnidad`, `textoCantidad` (Task 2).
- Produces: `RecetaNutricion.ingredientes: IngredienteReceta[]`.

- [ ] **Step 1:** `nutricion_ingredientes(id, nombre, orden, cantidad, unidad)` en el select. Mapear `cantidad` con `Number()` (PostgREST devuelve `numeric` como número o string según el caso) y `unidad` con `esUnidad(...) ? ... : null`.
- [ ] **Step 2:** En la receta: si `textoCantidad(...)` da texto y la unidad no es `a_gusto`, `<strong className="font-bold text-ink">200 g</strong> Pechuga`; si es `a_gusto`, `Sal <strong>a gusto</strong>`; si no hay, igual que hoy.
- [ ] **Step 3:** `npx tsc --noEmit -p .` limpio.

### Task 5: Formulario y acción del admin

**Files:**
- Modify: `app/admin/nutricion/FormularioReceta.tsx`
- Modify: `app/admin/nutricion/actions.ts`

**Interfaces:**
- Consumes: `UNIDADES`, `UnidadIngrediente`, `leerIngredientesFormulario` (Task 2); `RecetaNutricion.ingredientes` (Task 4).

- [ ] **Step 1:** Estado del form `ingredientes: FilaIngrediente[]` con `type FilaIngrediente = { nombre: string; cantidad: string; unidad: UnidadIngrediente | "" }`. Inicial: de la receta (`cantidad` → `formatearNumero`), del prellenado (`{nombre, cantidad: "", unidad: ""}`) o una fila vacía.
- [ ] **Step 2:** Componente `ListaIngredientes` (en el mismo archivo, al lado de `ListaOrdenable`) con fila `[cantidad inputMode="decimal" w-20] [select unidad w-28] [nombre flex-1]` + subir/bajar/eliminar reutilizando `BotonLista`. En mobile la fila parte en dos líneas: cantidad+unidad arriba, nombre abajo (`grid grid-cols-[5rem_7rem_1fr]` desde `sm`, `flex-wrap` abajo). Elegir `a_gusto` limpia y deshabilita la cantidad. Descripción de la sección: "Una fila por ingrediente, con la cantidad para 1 porción. La cantidad es opcional (ej. sal a gusto)."
- [ ] **Step 3:** La acción usa `leerIngredientesFormulario(JSON.parse(...))`; si `!ok` devuelve el error tal cual; si queda vacía, "Agregá al menos un ingrediente."; manda `p_ingredientes: ingredientes` (array de objetos).
- [ ] **Step 4:** `tsc` + `eslint app/admin/nutricion` limpios.

### Task 6: Hoja "Ingredientes que vas a necesitar" en Mis comidas

**Files:**
- Create: `app/nutricion/agenda/ListaIngredientes.tsx`
- Modify: `app/nutricion/agenda/AgendaNutricion.tsx`

**Interfaces:**
- Consumes: `juntarIngredientes`, `RecetaConIngredientes` (Task 3); `RecetaNutricion` con ingredientes (Task 4); `HojaInferior`; `diasDeLaSemana`, `MESES`, `diaLargo`, `rangoMes` (`lib/fecha.ts`).

- [ ] **Step 1:** `ListaIngredientes` props: `abierto`, `vistaInicial: "dia" | "semana" | "mes"`, `fechaDia: string`, `fechaFoco: string`, `comidasPorDia: Map<string, ComidaAgenda[]>`, `recetas: RecetaNutricion[]`, `totalCategorias: number`, `onCerrar`. Calcula las fechas del período (día / `diasDeLaSemana(fechaFoco)` / todos los días de `rangoMes`), junta los `receta?.id ?? null` de esas fechas y llama `juntarIngredientes`. "Faltan N" = `fechas.length * totalCategorias - categorías cubiertas por día` (cuenta momentos del día, no recetas).
- [ ] **Step 2:** Tildes: `useIngredientesTildados(clavePeriodo)` en el mismo archivo — lee/escribe `localStorage["mis-comidas:tildados"]` (objeto `{ [clavePeriodo]: string[] }`, se quedan las 12 claves más recientes) con `try/catch` en cada acceso; la clave de período es `dia:YYYY-MM-DD`, `semana:<lunes>`, `mes:YYYY-MM`. Se lee en un efecto al abrir (no en el render inicial, para no romper la hidratación).
- [ ] **Step 3:** UI: selector Día/Semana/Mes (mismo estilo que el toggle Semana/Mes), rango ("Miércoles 23 de septiembre" / "21 – 27 septiembre" / "Septiembre 2026"), resumen "14 ingredientes · de 9 comidas", aviso suave de faltantes, nota de recetas no disponibles, lista de botones `aria-pressed` con check circular + nombre + cantidad a la derecha + "en N comidas · Receta, Receta" debajo; tachado y atenuado cuando está tildado. "Desmarcar todo" si hay alguno. Estado vacío para el período sin comidas: "No hay comidas planificadas en este período."
- [ ] **Step 4:** En `AgendaNutricion`: estado `listaAbierta`, botón secundario con ícono `ShoppingBasket` arriba de "Explorar recetas", visible si hay alguna comida en el rango visible (semana o mes de `fechaFoco`). `vistaInicial` = `vista`.
- [ ] **Step 5:** `tsc` + `eslint app/nutricion` limpios.

### Task 7: Verificación final

- [ ] `npx vitest run`, `npx tsc --noEmit -p .`, `npx eslint app components lib`, `npx next build`.
- [ ] Página temporal `app/zz-preview-agenda/page.tsx` con datos de ejemplo (fuera del middleware) para mirar la hoja a 390px y tildar; borrarla después.
- [ ] Commits por tarea en `nutricion` una vez que el usuario confirme el rediseño del calendario (hoy sin commitear en el mismo árbol).
