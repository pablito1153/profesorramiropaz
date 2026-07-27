# Editor de repeticiones por serie (constructor de rutinas)

## Problema

El profesor quiere poder configurar esquemas variables (`10, 10, 8, 6`) en vez de un
único valor fijo por ejercicio (`4×10`). El modelo de datos y la lógica ya lo
soportan (`lib/repeticiones.ts`, formato `"10"` uniforme o `"8-8-6-4"` variable),
pero el único punto de edición — `CampoRepeticiones` en
`app/admin/entrenamientos/constructor/TarjetaEjercicio.tsx` — es un input de texto
con `inputMode="numeric"`. En el teclado numérico de un celular no hay tecla de
guion, así que en la práctica solo se puede escribir dígitos: el profesor no puede
usar la función que ya existe.

## Alcance

Solo `app/admin/entrenamientos/constructor/TarjetaEjercicio.tsx` (los inputs
`CampoNumero` y `CampoRepeticiones`).

- Las plantillas de día se crean *desde* el constructor ("Guardar día como
  plantilla"), no tienen su propio editor.
- `ControlDia.tsx`, `PlanSoloLectura.tsx`, `RegistrarEntrenamiento.tsx` y
  `GestionPlantillasDia.tsx` solo muestran el valor ya guardado, con
  `formatearRepeticiones` / `repeticionesDeLaSerie`.
- **No es el único punto de edición de `series`/`repeticiones` en la app**:
  `app/admin/entrenamientos/plantillas/GestionPlantillas.tsx` ("Plantillas de
  bloque") tiene dos copias del mismo patrón viejo — un campo de texto de
  repeticiones (`type="text" inputMode="numeric"`) más un campo de series que
  se deshabilita solo cuando las repeticiones ya son variables — en su
  formulario de agregar ejercicio (~líneas 392-418) y en el de editar ejercicio
  (~líneas 297-322). Ese archivo queda **fuera de alcance de este cambio**: no
  se toca su código en esta ronda, así que ahí persiste el mismo problema de
  no poder escribir un guion desde el teclado numérico de un celular. Queda
  como trabajo pendiente conocido: extraer la lógica equivalente a
  `BadgeRepeticiones`/`PanelRepeticiones` (ver sección "Diseño" más abajo) a
  un componente compartido para que `GestionPlantillas.tsx` la reutilice, en
  vez de duplicar el arreglo ahí también.

**Sin cambios de datos ni de servidor**: `EjercicioBorrador.repeticiones` sigue
siendo `string` en el mismo formato, y la validación existente en
`app/admin/entrenamientos/actions.ts` y `app/admin/entrenamientos/plantillas/actions.ts`
(`repeticionesValidas` + `seriesCoincideConRepeticiones`) sigue aplicando sin
modificaciones — el editor nuevo solo tiene que seguir produciendo strings válidos
en ese formato.

## Diseño

### Antes

Dos inputs siempre visibles y siempre editables: `CampoNumero` (series, se
deshabilita solo cuando `repeticiones` ya es variable) + `CampoRepeticiones`
(texto libre `"10"` o `"8-8-6-4"`).

### Después

Dos piezas — `BadgeRepeticiones` (en la fila de cabecera) y `PanelRepeticiones`
(debajo, sibling de esa fila) — coordinadas por un único estado `seriesAbierta`
levantado en `TarjetaEjercicio`, siguiendo el mismo patrón que ya usa la tarjeta
para las observaciones (`notaAbierta`: un botón en la cabecera que abre una fila
editable de ancho completo debajo, no anidada dentro de la cabecera):

- **Colapsado** (estado por defecto): `BadgeRepeticiones`, de solo lectura, con
  `formatearRepeticiones(series, repeticiones)` (`"4×10"` o `"8-8-6-4"`),
  clickeable (hover), con un ícono al lado (filas apiladas, p. ej. `Rows3` de
  lucide) que señala "editar por serie". Reemplaza tanto a `CampoNumero` como a
  `CampoRepeticiones` — ya no hay un campo de "series" separado, porque hoy ese
  campo ya termina siendo puramente derivado de la cantidad de valores de
  repeticiones en modo variable.
- **Expandido** (al tocar el badge, toggle igual que `notaAbierta`):
  `PanelRepeticiones` aparece como sibling de la fila de cabecera (mismo nivel
  que el input de `notaAbierta`, no anidado dentro de la cabecera — así
  `overflow-x-auto` tiene ancho de sobra para scrollear en vez de desbordar la
  tarjeta), con una cajita numérica por serie (`inputMode="numeric"`, cada una
  un único entero — nunca hace falta escribir un guion), más:
  - Botón `+` al final: agrega una serie, clonando el valor de la última cajita
    (o `10` si no hay ninguna).
  - Botón `–` al final: quita la última serie. Deshabilitado/oculto cuando
    queda 1 sola serie (mínimo).
  - Tocar el badge de nuevo colapsa el panel.

  Cada cajita usa el mismo estilo visual (`w-11`, `bg-surface`) que el
  `CampoNumero` actual, en una fila de ancho completo con `overflow-x-auto`
  para esquemas largos (p. ej. 6-8 series) sin romper el layout de la tarjeta.

- **Estado flotante (arrastrando)**: sin cambios — sigue mostrando solo el
  badge de `formatearRepeticiones`, sin controles.

### Serialización

Las cajitas son la única fuente de verdad mientras el editor está abierto. Al
cerrarlo (o en cada cambio, indistinto para el padre):

- Si todos los valores son iguales → se guarda como uniforme: `repeticiones =
  String(valor)`, `series = cantidad de cajitas`. Esto mantiene el badge
  colapsado compacto (`"4×10"`) en el caso común, en vez de degradar a
  `"10-10-10-10"`.
- Si difieren → `repeticiones = valores.join("-")`, `series = cantidad de
  cajitas`.

En ambos casos el resultado es válido para `repeticionesValidas` /
`seriesCoincideConRepeticiones` por construcción (siempre entre 1 y N enteros
positivos, cantidad de valores == cantidad de cajitas), así que no hace falta
tocar la validación del servidor.

### Accesibilidad

Mismo patrón que el botón de notas: `aria-pressed` en el badge/ícono que abre el
editor, `aria-label` descriptivo por cajita (`Serie 1 de <nombre ejercicio>`,
etc.), y los botones `+`/`–` con `aria-label` explícito ("Agregar serie",
"Quitar última serie").

### Testing

- Manual en el navegador (dev server): abrir el constructor, expandir el editor
  en un ejercicio, cargar un esquema piramidal (`10, 10, 8, 6`), colapsar y
  confirmar que el badge muestra `8-8-6-4`... es decir el formato correcto sin
  redundancia. Guardar la rutina y confirmar que persiste (recargar y volver a
  abrir el constructor).
- Confirmar en `RegistrarEntrenamiento` (vista del alumno) que la cantidad de
  inputs de reps por ejercicio coincide con las series cargadas y que el
  objetivo de reps mostrado por serie es el correcto (usa
  `repeticionesDeLaSerie`, ya probado, no debería requerir cambios).
- Probar el caso uniforme simple (dejar el default 4×10 sin tocar nada) para
  confirmar que no se rompió el camino más común.
- Probar el mínimo (quitar hasta que quede 1 serie, confirmar que `–` se
  deshabilita) y agregar varias series seguidas (7-8) para confirmar que el
  `overflow-x-auto` funciona bien en mobile.
