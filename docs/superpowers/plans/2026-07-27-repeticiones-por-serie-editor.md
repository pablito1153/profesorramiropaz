# Editor de repeticiones por serie — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar los inputs fijos de series/repeticiones del constructor de rutinas por un editor expandible con una cajita numérica por serie, para que se puedan cargar esquemas variables (`10, 10, 8, 6`) sin depender de escribir un guion (imposible en el teclado numérico de un celular).

**Architecture:** Sin cambios de datos ni de servidor. `EjercicioBorrador.repeticiones` sigue siendo el mismo `string` (`"10"` uniforme o `"8-8-6-4"` variable). Se agregan dos funciones puras a `lib/repeticiones.ts` para traducir entre ese string y un `number[]` por serie, y se reemplazan los dos inputs de `TarjetaEjercicio.tsx` (`CampoNumero` + `CampoRepeticiones`) por un único componente `EditorRepeticiones` que colapsa/expande dentro de la misma tarjeta, igual que ya hace el campo de observaciones (`notaAbierta`).

**Tech Stack:** Next.js 16 / React 19 / TypeScript, Tailwind, lucide-react (`Rows3`, `Plus`, `Minus`).

## Global Constraints

- No modificar `app/admin/entrenamientos/actions.ts` ni `app/admin/entrenamientos/plantillas/actions.ts`: la validación existente (`repeticionesValidas` + `seriesCoincideConRepeticiones`) ya cubre cualquier string que el nuevo editor pueda producir.
- No modificar ninguna otra pantalla (`ControlDia.tsx`, `PlanSoloLectura.tsx`, `RegistrarEntrenamiento.tsx`, `GestionPlantillasDia.tsx`): solo consumen `formatearRepeticiones` / `repeticionesDeLaSerie`, que no cambian de firma.
- Este proyecto no tiene suite de tests automatizados (no hay `vitest`/`jest` en `package.json`, cero archivos `*.test.ts(x)` fuera de `node_modules`). La verificación de cada tarea es: `npx tsc --noEmit`, `npm run lint`, y — en la tarea final — comprobación manual en el navegador con el servidor de desarrollo. No inventar un framework de testing nuevo para esto.
- Mínimo 1 serie siempre (el botón de quitar se deshabilita en ese punto).
- Todo entero de reps debe ser positivo (`n > 0`), igual que hoy exige `repeticionesValidas`.

---

### Task 1: Funciones puras de conversión array ⇄ string en `lib/repeticiones.ts`

**Files:**
- Modify: `lib/repeticiones.ts`

**Interfaces:**
- Consumes: `esRepeticionesVariable`, `parsearRepeticiones` (ya existen en el mismo archivo, líneas 16-23).
- Produces:
  - `valoresPorSerie(series: number, repeticiones: string): number[]` — el array de reps objetivo, una entrada por serie, sea el plan uniforme o variable.
  - `arregloARepeticiones(valores: number[]): string` — el string a guardar (formato uniforme si todos los valores son iguales, o unido con `-` si difieren).

Task 2 depende de estas dos funciones para leer y escribir el estado del editor.

- [ ] **Step 1: Agregar `valoresPorSerie`**

Insertar después de `repeticionesDeLaSerie` (línea 45 actual, antes del cierre del archivo):

```ts
/** El array completo de reps objetivo, una entrada por serie — expande el valor uniforme si hace falta. */
export function valoresPorSerie(series: number, repeticiones: string): number[] {
  if (esRepeticionesVariable(repeticiones)) return parsearRepeticiones(repeticiones);
  const valor = parsearRepeticiones(repeticiones)[0] ?? 0;
  return Array.from({ length: series }, () => valor);
}
```

- [ ] **Step 2: Agregar `arregloARepeticiones`**

Inmediatamente después de `valoresPorSerie`:

```ts
/** El string a guardar a partir de un array editado a mano: uniforme si todos los valores coinciden, variable si no. */
export function arregloARepeticiones(valores: number[]): string {
  const distintos = new Set(valores);
  return distintos.size <= 1 ? String(valores[0] ?? 0) : valores.join("-");
}
```

- [ ] **Step 3: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: sin errores nuevos relacionados a `lib/repeticiones.ts`.

- [ ] **Step 4: Verificación manual rápida (sin test runner)**

No hay suite de tests en el proyecto. Verificar la lógica con un script descartable:

```bash
npx tsx -e "
import { valoresPorSerie, arregloARepeticiones } from './lib/repeticiones';
console.log(valoresPorSerie(4, '10'));           // [10,10,10,10]
console.log(valoresPorSerie(4, '10-10-8-6'));    // [10,10,8,6]
console.log(arregloARepeticiones([10,10,10,10])); // '10'
console.log(arregloARepeticiones([10,10,8,6]));   // '10-10-8-6'
console.log(arregloARepeticiones([]));            // '0'
"
```

Si `tsx` no está instalado, usar `node --loader ts-node/esm` no hace falta — alternativamente pegar las mismas llamadas en un archivo temporal `scratch.ts` en la raíz, correr con `npx tsx scratch.ts`, y borrarlo después. Confirmar que la salida coincide con los comentarios de arriba antes de seguir.

- [ ] **Step 5: Commit**

```bash
git add lib/repeticiones.ts
git commit -m "$(cat <<'EOF'
Agregar conversion array/string para editar reps por serie

valoresPorSerie y arregloARepeticiones son las funciones puras que va a
usar el nuevo editor expandible del constructor (Task 2) para traducir
entre el string guardado y las cajitas editables.
EOF
)"
```

---

### Task 2: Reemplazar `CampoNumero` + `CampoRepeticiones` por `EditorRepeticiones`

**Files:**
- Modify: `app/admin/entrenamientos/constructor/TarjetaEjercicio.tsx`

**Interfaces:**
- Consumes: `valoresPorSerie`, `arregloARepeticiones` (de Task 1), `formatearRepeticiones` (ya existente), `EjercicioBorrador` (de `./tipos`, sin cambios).
- Produces: el componente `EditorRepeticiones`, usado únicamente dentro de este archivo — no se exporta ni lo consume ningún otro archivo.

- [ ] **Step 1: Actualizar el import de `lib/repeticiones`**

En la línea 6 actual:

```ts
import { formatearRepeticiones, sanearRepeticiones } from "@/lib/repeticiones";
```

Reemplazar por:

```ts
import { arregloARepeticiones, formatearRepeticiones, valoresPorSerie } from "@/lib/repeticiones";
```

(`sanearRepeticiones` ya no hace falta: el nuevo editor nunca acepta texto libre, solo números por cajita.)

- [ ] **Step 2: Actualizar el import de íconos**

En la línea 4 actual:

```ts
import { CircleHelp, GripVertical, StickyNote, Trash2 } from "lucide-react";
```

Reemplazar por:

```ts
import { CircleHelp, GripVertical, Minus, Plus, Rows3, StickyNote, Trash2 } from "lucide-react";
```

- [ ] **Step 3: Reemplazar el bloque de controles en el render principal**

El bloque actual (líneas 65-78 del archivo original) es:

```tsx
        {flotante ? (
          <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-xs text-ink">
            {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones)}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 text-xs">
            <CampoNumero
              etiqueta={`Series de ${ejercicio.nombre}`}
              valor={ejercicio.series}
              disabled={ejercicio.repeticiones.includes("-")}
              onCambiar={(v) => onCambiar?.({ series: v })}
            />
            <span className="text-muted">×</span>
            <CampoRepeticiones
              etiqueta={`Repeticiones de ${ejercicio.nombre}`}
              valor={ejercicio.repeticiones}
              onCambiar={(valor, series) => onCambiar?.(series ? { repeticiones: valor, series } : { repeticiones: valor })}
            />
          </span>
        )}
```

Reemplazarlo por:

```tsx
        {flotante ? (
          <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-xs text-ink">
            {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones)}
          </span>
        ) : (
          <EditorRepeticiones
            nombreEjercicio={ejercicio.nombre}
            series={ejercicio.series}
            repeticiones={ejercicio.repeticiones}
            onCambiar={(series, repeticiones) => onCambiar?.({ series, repeticiones })}
          />
        )}
```

- [ ] **Step 4: Borrar `CampoNumero` y `CampoRepeticiones`**

Borrar las dos funciones completas (líneas 128-186 del archivo original: desde `function CampoNumero({` hasta el cierre de `function CampoRepeticiones({...}`).

- [ ] **Step 5: Escribir `EditorRepeticiones`**

Agregar al final del archivo, en el lugar donde estaban las dos funciones borradas:

```tsx
/**
 * Badge colapsado con el resumen ("4×10" o "8-8-6-4"); al tocarlo se abre
 * una cajita numérica por serie debajo, dentro de la misma tarjeta — mismo
 * patrón que el campo de observaciones (ver `notaAbierta` más arriba). Cada
 * cajita es un entero simple: nunca hace falta escribir un guion a mano
 * (antes era el único punto de entrada del formato variable, y en el
 * teclado numérico de un celular no hay tecla de guion).
 */
function EditorRepeticiones({
  nombreEjercicio,
  series,
  repeticiones,
  onCambiar,
}: {
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  onCambiar: (series: number, repeticiones: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const valores = valoresPorSerie(series, repeticiones);

  function cambiarValor(indice: number, nuevoValor: number) {
    const siguientes = valores.map((v, i) => (i === indice ? nuevoValor : v));
    onCambiar(siguientes.length, arregloARepeticiones(siguientes));
  }

  function agregarSerie() {
    const siguientes = [...valores, valores[valores.length - 1] ?? 10];
    onCambiar(siguientes.length, arregloARepeticiones(siguientes));
  }

  function quitarSerie() {
    if (valores.length <= 1) return;
    const siguientes = valores.slice(0, -1);
    onCambiar(siguientes.length, arregloARepeticiones(siguientes));
  }

  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-pressed={abierto}
        aria-label={`Editar series y repeticiones de ${nombreEjercicio}`}
        className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
          abierto ? "bg-blue-light/20 text-blue-light" : "bg-surface text-ink hover:text-blue-light"
        }`}
      >
        {formatearRepeticiones(series, repeticiones)}
        <Rows3 className="h-3 w-3" />
      </button>

      {abierto && (
        <div className="scroll-blue flex items-center gap-1 overflow-x-auto rounded-md bg-surface p-1.5">
          {valores.map((valor, indice) => (
            <input
              key={indice}
              type="number"
              inputMode="numeric"
              min="1"
              value={valor}
              aria-label={`Serie ${indice + 1} de ${nombreEjercicio}`}
              onChange={(e) => {
                const n = Number(e.target.value);
                cambiarValor(indice, Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
              }}
              className="hover-field w-11 shrink-0 rounded-md bg-surface-high px-1 py-1 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          ))}
          <button
            type="button"
            onClick={quitarSerie}
            disabled={valores.length <= 1}
            aria-label="Quitar última serie"
            className="shrink-0 rounded-md p-1 text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={agregarSerie}
            aria-label="Agregar serie"
            className="shrink-0 rounded-md p-1 text-muted transition-colors hover:text-blue-light"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 6: Verificar tipos y lint**

Run: `npx tsc --noEmit`
Expected: sin errores. En particular, confirmar que no queda ninguna referencia colgante a `CampoNumero`, `CampoRepeticiones` ni `sanearRepeticiones` en este archivo.

Run: `npm run lint`
Expected: sin errores nuevos en `TarjetaEjercicio.tsx`.

- [ ] **Step 7: Commit**

```bash
git add app/admin/entrenamientos/constructor/TarjetaEjercicio.tsx
git commit -m "$(cat <<'EOF'
Reemplazar inputs fijos de series/reps por editor expandible

CampoNumero + CampoRepeticiones dependian de escribir un guion a mano
para cargar un esquema variable, imposible en el teclado numerico de un
celular. EditorRepeticiones colapsa a un badge (igual formato que antes)
y expande una cajita entera por serie, con botones para agregar/quitar
series - nunca hace falta tipear un guion.
EOF
)"
```

---

### Task 3: Verificación manual en el navegador

**Files:** ninguno (solo verificación).

- [ ] **Step 1: Levantar el servidor de desarrollo**

Run: `npm run dev`

- [ ] **Step 2: Abrir el constructor de rutinas de un alumno**

Navegar a `/admin/entrenamientos/constructor` (o la ruta con `?diaId=...` que use el flujo real) y confirmar que cada ejercicio muestra el badge `"4×10"` en vez de los dos inputs de antes.

- [ ] **Step 3: Probar el caso uniforme sin tocar nada**

Agregar un ejercicio nuevo, confirmar que aparece con el default `"4×10"` sin abrir el editor, y que se guarda igual que antes (sin regresión del camino más común).

- [ ] **Step 4: Cargar un esquema piramidal**

Tocar el badge de un ejercicio existente, confirmar que se abren 4 cajitas con `10, 10, 10, 10`. Cambiar los valores a `10, 10, 8, 6`. Confirmar que el botón `+` agrega una quinta cajita (clonando el último valor) y que `–` la quita de nuevo. Cerrar el editor (tocar el badge) y confirmar que ahora muestra `"10-10-8-6"`.

- [ ] **Step 5: Confirmar el mínimo de 1 serie**

Quitar series hasta que quede 1 sola; confirmar que el botón `–` queda deshabilitado y no baja de 1.

- [ ] **Step 6: Guardar y recargar**

Guardar la rutina, recargar la página, volver a abrir el constructor y confirmar que el esquema `"10-10-8-6"` persiste tal cual.

- [ ] **Step 7: Confirmar la vista del alumno**

Como alumno (o revisando `RegistrarEntrenamiento`), abrir el día con ese ejercicio y confirmar que aparecen 4 filas de reps con el objetivo correcto por serie (`10, 10, 8, 6`) usando `repeticionesDeLaSerie` — sin cambios de código ahí, solo confirmar que no se rompió.

- [ ] **Step 8: Confirmar plantillas**

Guardar el día como plantilla ("Guardar día como plantilla") y confirmar en `GestionPlantillasDia` que el resumen muestra `formatearRepeticiones` correctamente para el esquema variable.
