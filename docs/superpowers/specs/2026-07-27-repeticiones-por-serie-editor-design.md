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

### Después (revisión 2: modal en vez de panel inline)

La primera versión implementada usaba un panel inline (`PanelRepeticiones`,
sibling de la fila de cabecera). Tras ver el resultado real en pantalla, se
prefirió un modal aparte: con esquemas variables largos el detalle por serie
no entraba cómodo ni quedaba claro ("10 8 9 12" pelado, sin indicar qué
número es cuál) en el espacio angosto de la tarjeta. El modal da lugar a una
etiqueta ("Serie N") por cada cajita, en una lista vertical sin pelear por
espacio horizontal.

Dos piezas — `BadgeRepeticiones` (en la fila de cabecera) y `ModalRepeticiones`
(modal aparte, montado como sibling de la tarjeta en el nivel superior de
`TarjetaEjercicio`) — coordinadas por un único estado `seriesAbierta` en
`TarjetaEjercicio`:

- **Cerrado** (estado por defecto): `BadgeRepeticiones`, de solo lectura, con
  `formatearRepeticiones(series, repeticiones)` (`"4×10"` o `"8-8-6-4"`),
  clickeable (hover), con un ícono al lado (filas apiladas, p. ej. `Rows3` de
  lucide) que señala "editar por serie". Reemplaza tanto a `CampoNumero` como a
  `CampoRepeticiones` — ya no hay un campo de "series" separado, porque hoy ese
  campo ya termina siendo puramente derivado de la cantidad de valores de
  repeticiones en modo variable.
- **Abierto** (al tocar el badge): `ModalRepeticiones` — mismo lenguaje visual
  que `ModalDemoEjercicio` (fondo oscuro `bg-night/90`, tarjeta centrada,
  Escape/click en el fondo cierran, botón `X` arriba a la derecha). Adentro:
  título con el nombre del ejercicio, una fila por serie con su etiqueta
  ("Serie 1", "Serie 2", ...) y su cajita numérica (`inputMode="numeric"`, un
  único entero — nunca hace falta escribir un guion), y debajo:
  - Botón "Quitar" (ícono `Minus`): quita la última serie. Deshabilitado
    cuando queda 1 sola serie (mínimo).
  - Botón "Agregar" (ícono `Plus`): agrega una serie, clonando el valor de la
    última cajita (o `10` si no hay ninguna).
  - Botón "Listo" al final: cierra el modal.

  Como el modal no está anidado dentro del `<div>` arrastrable de la tarjeta
  (es un sibling en el nivel superior del componente), no interfiere en
  absoluto con el gesto de arrastre de `useArrastre`.

- **Estado flotante (arrastrando)**: sin cambios — sigue mostrando solo el
  badge de `formatearRepeticiones`, sin controles, y el modal no se monta
  (`{!flotante && (<ModalRepeticiones ... />)}`).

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

`aria-label` en el badge (`"Editar series y repeticiones de <nombre>"`); el
modal usa `role="dialog"` + `aria-modal="true"` + `aria-label` con el nombre
del ejercicio (mismo patrón que `ModalDemoEjercicio`), `aria-label`
descriptivo por cajita (`Serie 1 de <nombre ejercicio>`, etc.), y los botones
"Agregar"/"Quitar" con `aria-label` explícito.

### Testing

- Manual en el navegador (dev server): abrir el constructor, tocar el badge de
  un ejercicio para abrir el modal, cargar un esquema piramidal (`10, 10, 8,
  6`), cerrar con "Listo" y confirmar que el badge muestra `8-8-6-4` — el
  formato correcto sin redundancia. Guardar la rutina y confirmar que persiste
  (recargar y volver a abrir el constructor).
- Confirmar en `RegistrarEntrenamiento` (vista del alumno) que la cantidad de
  inputs de reps por ejercicio coincide con las series cargadas y que el
  objetivo de reps mostrado por serie es el correcto (usa
  `repeticionesDeLaSerie`, ya probado, no debería requerir cambios).
- Probar el caso uniforme simple (dejar el default 4×10 sin tocar nada) para
  confirmar que no se rompió el camino más común.
- Probar el mínimo (quitar hasta que quede 1 serie, confirmar que "Quitar" se
  deshabilita) y agregar varias series seguidas (7-8) para confirmar que la
  lista vertical del modal sigue siendo legible y no corta contra los bordes
  de la pantalla en mobile.
- Confirmar que el modal no interfiere con el arrastre de la tarjeta (no debe
  disparar un drag al tocar cualquier control adentro) y que Escape / click en
  el fondo oscuro lo cierran igual que el botón "Listo".
