# Creador de plantillas — Implementation Plan

**Goal:** Que el profe cree y edite plantillas (de bloque y de día) desde la página de Plantillas, sin pasar por un alumno, reusando el editor de rutinas que ya existe.

**Architecture:** El editor de rutinas ya recibe su estado inicial y su estado interno no sabe nada de alumnos. Se extrae su cuerpo a `EditorBloques` y quedan dos cáscaras finas encima: `ConstructorRutina` (rutina de un alumno) y `EditorPlantilla` (plantilla). La única diferencia entre "desde cero" y "desde otra plantilla" es el valor inicial del borrador.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind v4, Supabase, framer-motion, vitest.

Spec de referencia: `docs/superpowers/specs/2026-08-01-creador-plantillas-design.md`.

## Global Constraints

- **Idioma del código:** identificadores, comentarios y texto de UI en español rioplatense (voseo).
- **Colores:** tokens del `@theme` de `app/globals.css`. `blue`/`blue-light` son ROJOS (`#c91725` / `#ed646e`), herencia de una paleta anterior. No renombrarlos.
- **SIN migraciones.** El esquema ya soporta todo (CASCADE verificado en las tres FK de composición). Ninguna task aplica DDL. Una task que proponga tocar el esquema está mal.
- **La producción está viva.** El profe usa la app ahora. Se trabaja en `main` local, se commitea, y NO se pushea hasta que la verificación manual pase y el usuario lo apruebe.
- **La extracción es mecánica.** La Task 1 no puede cambiar comportamiento: mismo markup, mismas clases, mismos handlers. Si aparece la tentación de "aprovechar y mejorar" algo del arrastre, no.
- **Las plantillas nunca son referenciadas:** al aplicarlas se copian con `id: null`. Ninguna task puede hacer que una rutina de alumno apunte a una plantilla.
- **Verificación en cada task:** `npx tsc --noEmit -p tsconfig.json` limpio y `npx eslint <archivos tocados>` limpio.
- **Línea de base del repo (2026-08-01):** `tsc` limpio · `npm test` 32 tests verdes · `npm run lint` con **2 errores PREEXISTENTES** (`app/turnos/page.tsx:69` y `app/admin/turnos/TurnosPanel.tsx`, `react-hooks/set-state-in-effect`) + 4 warnings. No son de este trabajo, no arreglarlos, no confundirlos con regresiones.
- **Commits:** en `main` local, sin push, sin ramas. Terminar cada mensaje con `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.

---

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `app/admin/entrenamientos/constructor/EditorBloques.tsx` **(nuevo)** | El cuerpo del editor: arrastre, huecos, agrupamiento, cajón, bloques, modales. No sabe qué se edita ni cómo se guarda. |
| `app/admin/entrenamientos/constructor/BarraGuardado.tsx` **(nuevo)** | Barra de "cambios sin guardar / descartar / confirmar". Compartida por los dos editores. |
| `app/admin/entrenamientos/constructor/ConstructorRutina.tsx` | Queda como cáscara: form de guardado del día + botones de alumno. |
| `app/admin/entrenamientos/constructor/tipos.ts` | Suma `bloquesDesdePlantilla` y `bloquesDesdePlantillaDia` (conversión a borrador con `id: null`). |
| `app/admin/entrenamientos/constructor/tipos.test.ts` **(nuevo)** | Tests de esas dos conversiones. |
| `lib/plantillas-admin.ts` | Suma `reemplazarPlantilla`; se le van las tres funciones de edición por-ejercicio. |
| `lib/plantillas-dia-admin.ts` | Suma `reemplazarPlantillaDia`. |
| `app/admin/entrenamientos/plantillas/actions.ts` | Suma `guardarPlantillaAction`; se le van las tres actions de edición por-ejercicio. |
| `app/admin/entrenamientos/plantillas/editor/page.tsx` **(nuevo)** | Ruta del editor: resuelve `tipo`/`desde`/`id` y carga los datos. |
| `app/admin/entrenamientos/plantillas/EditorPlantilla.tsx` **(nuevo)** | Cáscara del editor para plantillas: nombre + form de guardado. |
| `app/admin/entrenamientos/plantillas/ModalNuevaPlantilla.tsx` **(nuevo)** | Wizard tipo → origen → (plantilla de partida). |
| `app/admin/entrenamientos/plantillas/PanelPlantillas.tsx` **(nuevo)** | Tiene las dos listas y el modal; reemplaza los dos `useEffect` de carga. |
| `app/admin/entrenamientos/plantillas/GestionPlantillas.tsx` | Pierde el editor inline de ejercicios; queda vista previa + acciones. |
| `app/admin/entrenamientos/plantillas/GestionPlantillasDia.tsx` | Suma las acciones Editar/Duplicar, recibe la lista por props. |
| `app/admin/entrenamientos/plantillas/page.tsx` | Carga las dos listas en el servidor y las baja a `PanelPlantillas`. |

---

### Task 1: Extraer `EditorBloques` y `BarraGuardado`

Mudanza pura. Al terminar, el constructor de un alumno tiene que comportarse **exactamente** igual que antes.

**Files:**
- Create: `constructor/EditorBloques.tsx`, `constructor/BarraGuardado.tsx`
- Modify: `constructor/ConstructorRutina.tsx`

**Qué se muda a `EditorBloques`:** `useArrastre`, `useArrastreBloque`, `useAnchoRedimensionable`, el `useMemo` de `vista`/`hueco`, `categorias`, `mediaPorEjercicio`, `agregarBloque`, `aplicarPlantilla`, `aplicarPlantillaDia`, `reordenarBloques`, `nuevoDesdeCatalogo`, `presionarDesdeCajon`, `agregarAlFinal`, `actualizarEjercicioEnBloque`, `cambiarAgrupamiento`, el estado `demo` y `editorSeriesAbierto`, el estado local de `plantillas`/`plantillasDia`, y los componentes `BloqueRutina`, `Hueco`, `ZonaFinDelDia`, `TarjetaFlotante`, `BotonGuardarPlantilla`.

**Qué queda en `ConstructorRutina`:** `guardado`/`referencia`/`borrador`, `useActionState(guardarRutinaDiaAction)`, la sincronización de ids de la respuesta, `hayCambios`, el `<form>` con los hidden inputs, y `BotonRenombrarDia`, `BotonDuplicarDia`, `BotonGuardarDiaComoPlantilla`.

**Interfaces:**
```ts
// EditorBloques
{
  bloques: BloqueBorrador[];
  setBloques: Dispatch<SetStateAction<BloqueBorrador[]>>;
  catalogo: Ejercicio[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  titulo: React.ReactNode;
  encabezado?: React.ReactNode;
  acciones?: React.ReactNode;
  maxBloques?: number;
  nombreBloqueEditable?: boolean;   // default true
  onPlantillaCreada?: (p: Plantilla) => void;
  onPlantillaDiaCreada?: (p: PlantillaDia) => void;
}

// BarraGuardado
{ hayCambios: boolean; guardando: boolean; error: string | null; onDescartar: () => void; formId: string; }
```

- `setBloques` con firma `Dispatch<SetStateAction<…>>` para que los `setBorrador(prev => …)` se muden sin editar sus cuerpos.
- `maxBloques`: cuando `bloques.length >= maxBloques`, no dibujar el botón "Nuevo bloque" ni `ZonaFinDelDia`, e ignorar los drops con `destino.tipo === "nuevo-bloque"` (tanto en `useArrastre` como en el `useMemo` de `vista`, para que la vista previa no prometa algo que el drop no hace).
- `nombreBloqueEditable={false}`: `BloqueRutina` no dibuja el `select` de tipo ni el input de nombre libre.
- Sin `onPlantillaCreada`, `BotonGuardarPlantilla` no se dibuja.
- El `useEffect` del `beforeunload` queda en la cáscara (depende de `hayCambios`, que es de la cáscara).

**Verification:**
- [ ] `npx tsc --noEmit -p tsconfig.json` limpio.
- [ ] `npx eslint` limpio sobre los tres archivos.
- [ ] `git diff --stat` muestra que `ConstructorRutina.tsx` bajó ~700 líneas y `EditorBloques.tsx` las tiene.
- [ ] Manual en `/admin/entrenamientos/alumnos/<id>` con "Editar rutina": arrastrar del cajón a un bloque, mover entre bloques, soltar al final para crear bloque, agrupar 2 y desagrupar, renombrar bloque, borrar ejercicio, "Editar repeticiones/tiempos", aplicar una plantilla de bloque y una de día, guardar bloque como plantilla, Confirmar cambios y recargar para ver que persistió.

---

### Task 2: Conversión plantilla → borrador, con tests

**Files:**
- Modify: `constructor/tipos.ts`
- Create: `constructor/tipos.test.ts`
- Modify: `constructor/EditorBloques.tsx` (que `aplicarPlantilla`/`aplicarPlantillaDia` usen las funciones nuevas)

**Interfaces:**
```ts
export function bloquesDesdePlantilla(plantilla: Plantilla): BloqueBorrador[]     // 1 bloque
export function bloquesDesdePlantillaDia(plantilla: PlantillaDia): BloqueBorrador[]
```

Ambas producen `id: null` en cada bloque y ejercicio, `clave` nueva vía `nuevaClave`, y `observaciones: null`. Es la mudanza del mapeo que hoy está inline en `aplicarPlantilla`/`aplicarPlantillaDia`, así que aplicar una plantilla en el constructor y abrir una en el editor comparten exactamente el mismo código.

`import type` de `Plantilla`/`PlantillaDia` desde los módulos `server-only`: es sólo tipo, se borra en compilación, y ya hay precedente en `ConstructorRutina.tsx`.

**Tests (vitest):**
- [ ] Todos los bloques y ejercicios salen con `id: null` — la garantía de que la original nunca se pisa.
- [ ] Las `clave` son únicas dentro del resultado y entre dos llamadas seguidas.
- [ ] Se preservan orden, `nombre`, `series`, `repeticiones`, `porLado`, `tipoMedida`, `sinPeso` y `agrupadoConAnterior`.
- [ ] `bloquesDesdePlantilla` devuelve exactamente un bloque, con el nombre de la plantilla.
- [ ] Una plantilla de día sin bloques devuelve `[]`.

**Verification:**
- [ ] `npm test` verde (32 previos + los nuevos).
- [ ] `npx tsc --noEmit` y `eslint` limpios.
- [ ] Manual: aplicar plantilla de bloque y de día en el constructor sigue igual.

---

### Task 3: Reemplazo en la capa de datos

**Files:**
- Modify: `lib/plantillas-admin.ts`, `lib/plantillas-dia-admin.ts`

**Interfaces:**
```ts
reemplazarPlantilla(id, nombre, ejercicios): Promise<{ ok: true } | { error: string }>
reemplazarPlantillaDia(id, nombre, bloques): Promise<{ ok: true } | { error: string }>
```

Extraer primero el armado de filas que hoy está dentro de `crearPlantillaDesdeEjercicios` y `crearPlantillaDiaDesdeBloques` a helpers (`insertarEjerciciosPlantilla`, `insertarBloquesPlantillaDia`), y que creación y reemplazo los compartan — así no se pueden desincronizar cuando se agregue una columna.

Reemplazo = `update nombre` → `delete` de los hijos (el CASCADE se encarga de los nietos) → reinsertar. Verificado contra el esquema real: `plantilla_ejercicios.plantilla_id`, `plantilla_dia_bloques.plantilla_dia_id` y `plantilla_dia_ejercicios.plantilla_dia_bloque_id` son todas `ON DELETE CASCADE`.

Si la reinserción falla, la plantilla queda con nombre nuevo y sin contenido. Devolver el error explicando eso; no hay transacción disponible desde el cliente JS y las plantillas no son datos críticos (no afectan rutinas asignadas). No inventar un RPC para esto.

**Verification:**
- [ ] `npx tsc --noEmit` y `eslint` limpios.
- [ ] Con `mcp__supabase__execute_sql`, sobre una plantilla de prueba creada a mano: contar bloques/ejercicios antes y después de un reemplazo, y confirmar que no quedaron filas huérfanas. Borrar la plantilla de prueba al terminar.

---

### Task 4: `guardarPlantillaAction`

**Files:**
- Modify: `app/admin/entrenamientos/plantillas/actions.ts`

**Interfaces:**
```ts
export type GuardarPlantillaState =
  | { ok: true; id: string; tipo: "bloque" | "dia" }
  | { ok: false; error: string }
  | undefined;

export async function guardarPlantillaAction(state, formData): Promise<GuardarPlantillaState>
```

FormData: `tipo`, `plantillaId` (vacío = crear), `nombre`, `borrador`.

- `getAdminActual()` primero, como todas las demás.
- Reusar `parsearBorrador` de `../actions` (exportarla si hace falta; misma forma serializada).
- `tipo` fuera de `"bloque" | "dia"` → error.
- Nombre vacío → error.
- Modo bloque: si hay más de un bloque con ejercicios → error ("Una plantilla de bloque es un solo grupo de ejercicios."). Guardar `bloques[0]?.ejercicios ?? []`.
- `revalidatePath("/admin/entrenamientos/plantillas")`.

**Verification:**
- [ ] `npx tsc --noEmit` y `eslint` limpios.
- [ ] Los cuatro caminos (crear/actualizar × bloque/día) se ejercitan en la verificación manual de la Task 6.

---

### Task 5: `EditorPlantilla` y su ruta

**Files:**
- Create: `plantillas/EditorPlantilla.tsx`, `plantillas/editor/page.tsx`

**`editor/page.tsx`** (Server Component): `getAdminActual()` o `redirect("/admin/login")`. `searchParams: Promise<{ tipo?: string; id?: string; desde?: string }>` — `await` antes de usar, como en `app/admin/login/page.tsx`. `tipo` inválido → `redirect` a la lista. Con `id` o `desde`, cargar con `obtenerPlantillaPorId` / `obtenerPlantillaDiaPorId`; si no existe → `redirect` a la lista. Cargar en un `Promise.all` catálogo, recientes, más utilizados y las dos listas de plantillas. `entrenados` no se carga: va `[]`.

**`EditorPlantilla.tsx`** (Client): estado `nombre`, `borrador`, `referencia` (`{ nombre, bloques }`) y `plantillaId`. `useActionState(guardarPlantillaAction)`, `<form>` con hidden inputs (`tipo`, `plantillaId`, `nombre`, `borrador`) igual que el constructor. `hayCambios` = nombre distinto **o** `!mismoContenido(...)`. Al volver `ok`, fijar `plantillaId` con el id devuelto y actualizar `referencia` — así el segundo Confirmar sobrescribe en vez de crear una plantilla duplicada. `beforeunload` con cambios pendientes.

Renderiza `<BarraGuardado>` + `<EditorBloques>` con el input de nombre como `encabezado`, `maxBloques={tipo === "bloque" ? 1 : undefined}` y `nombreBloqueEditable={tipo === "dia"}`. En modo bloque, el nombre de la plantilla se copia al nombre del único bloque al serializar.

Título de la página según el caso: "Nueva plantilla de día", "Editando: X", "Copia de: X".

**Verification:**
- [ ] `npx tsc --noEmit` y `eslint` limpios.
- [ ] `npm run build` pasa (la ruta nueva compila).
- [ ] Entrar a mano a `?tipo=dia`, `?tipo=dia&id=<real>`, `?tipo=dia&desde=<real>`, `?tipo=bloque`, y a `?tipo=chirimbolo` y `?tipo=dia&id=<uuid-inexistente>` para ver que redirigen.

---

### Task 6: Modal, panel y limpieza de la página

**Files:**
- Create: `plantillas/ModalNuevaPlantilla.tsx`, `plantillas/PanelPlantillas.tsx`
- Modify: `plantillas/page.tsx`, `plantillas/GestionPlantillas.tsx`, `plantillas/GestionPlantillasDia.tsx`

- `page.tsx` carga `listarPlantillas()` y `listarPlantillasDia()` en el servidor y las baja a `PanelPlantillas`.
- `PanelPlantillas` (client) tiene las dos listas en estado, el botón "Nueva plantilla", el modal, y le pasa a cada `Gestion…` su lista y su `recargar`. Se van los dos `useEffect` de carga y sus spinners.
- `ModalNuevaPlantilla`: paso 1 tipo, paso 2 origen, paso 3 (sólo si "desde otra") selector de esa familia con buscador si hay más de 8. Volver al paso anterior. Cierra con Escape, click en el fondo y botón. "Desde otra plantilla" deshabilitado con motivo si esa familia está vacía. Elegir navega con `router.push` a la ruta del editor.
- `GestionPlantillas` pierde todo el editor inline (`agregando`, `editandoId`, los estados de series/reps/checkboxes y sus handlers) y queda como `GestionPlantillasDia`: vista previa desplegable de sólo lectura + acciones **Editar · Duplicar · Renombrar · Borrar**. Editar y Duplicar son `Link`s al editor.
- `GestionPlantillasDia` suma las mismas acciones Editar y Duplicar.

Ambas listas quedan con el mismo layout de fila. Si aparece markup idéntico en las dos, extraer el componente de fila compartido; si sólo se parecen, dejarlas separadas (los datos difieren: una tiene bloques, la otra no).

**Verification:**
- [ ] `npx tsc --noEmit` y `eslint` limpios.
- [ ] Manual del flujo completo, los ocho caminos:
  - Nueva plantilla → bloque → desde cero → armar → guardar → aparece en la lista.
  - Nueva plantilla → día → desde cero → dos bloques con una biserie → guardar → aparece con el conteo correcto.
  - Nueva plantilla → día → desde otra → elegir una → guardar → **hay dos plantillas y la original está intacta** (verificar contenido).
  - Nueva plantilla → bloque → desde otra → ídem.
  - Editar una plantilla de día existente → cambiar reps y agregar un ejercicio → guardar → se actualizó esa misma, no se creó otra.
  - Editar una de bloque → ídem.
  - Guardar dos veces seguidas en el mismo editor recién creado → sigue habiendo **una sola** plantilla.
  - Renombrar y borrar desde la lista siguen funcionando.

---

### Task 7: Borrar lo que quedó sin uso

**Files:**
- Modify: `lib/plantillas-admin.ts`, `plantillas/actions.ts`

Borrar `agregarEjercicioPlantilla`, `editarEjercicioPlantilla`, `eliminarEjercicioPlantilla` y sus tres actions, más `CrearPlantillaState`/`crearPlantillaAction` si el modal los dejó sin usar (la creación pasa por `guardarPlantillaAction`).

Antes de borrar cada una, `grep` del nombre en todo el repo para confirmar que no queda ninguna referencia. `crearPlantilla` (la de sólo nombre) también se va si nadie la llama.

**Verification:**
- [ ] `grep -rn "<nombre>" app lib components` sin resultados para cada símbolo borrado.
- [ ] `npx tsc --noEmit` limpio.

---

### Task 8: Verificación final

**Verification:**
- [ ] `npx tsc --noEmit -p tsconfig.json` limpio.
- [ ] `npm test` verde.
- [ ] `npm run lint` con **exactamente** los 2 errores preexistentes y ninguno más.
- [ ] `npm run build` pasa.
- [ ] Repaso manual del constructor de un alumno (Task 1) **y** del flujo de plantillas (Task 6), uno detrás del otro, para confirmar que no se rompió nada de lo viejo.
- [ ] Consultar la base con `mcp__supabase__execute_sql`: ninguna fila huérfana en `plantilla_ejercicios`, `plantilla_dia_bloques` ni `plantilla_dia_ejercicios`.
- [ ] Recién ahí, preguntarle al usuario si se pushea.
