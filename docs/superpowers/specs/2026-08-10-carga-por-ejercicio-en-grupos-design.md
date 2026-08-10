# Cargar la biserie por ejercicio, no por vueltas

El selector numérico de un grupo alternado deja de elegir sólo qué video se
mira: pasa a elegir **qué ejercicio se está cargando**. La pestaña `1` muestra
el ejercicio 1 entero —video, sus N series con los campos a completar, y su
RPE—; la `2`, lo mismo con el segundo.

Es un pedido explícito del cliente. Se documenta acá el costo que tiene, más
abajo.

## Situación actual

`GrupoAlternado` (`app/entrenamientos/GrupoAlternado.tsx`) arma la tarjeta en
cuatro secciones: encabezado, `SelectorEjercicioGrupo` (pestañas + franja del
ejercicio activo), **la tabla de vueltas** y los bloques de RPE apilados.

La tabla de vueltas ordena la carga por orden real de ejecución: vuelta 1 con
una fila por ejercicio, vuelta 2 igual, etc. Fue la decisión central del diseño
original de biseries (`2026-07-30-biseries-design.md`): la pantalla sigue el
orden en que se entrena, no el orden en que está planificado.

El selector, agregado después (`2026-08-07-selector-video-biseries-design.md`),
sólo afecta a la franja de arriba (nombre, objetivo, última vez, demos).

## Qué se construye

La tarjeta pasa a ser **100% por ejercicio**. La tabla de vueltas desaparece.

Cada pestaña muestra un panel con todo lo del ejercicio:

1. La franja de hoy: nombre, observaciones, objetivo, "última vez", demos.
2. Su tabla de series: `Serie | reps/tiempo | Últ. vez | Hoy`, una fila por
   serie — exactamente la misma que usa la tarjeta de ejercicio suelto.
3. Su `BloqueRpe`, que baja de pie de tarjeta a adentro del panel.

El encabezado (`TRISERIE · 3 VUELTAS` + "Hacé una serie de cada ejercicio,
alternando") no se toca: es lo único que queda contando cómo se ejecuta el
grupo.

### El costo aceptado

Se pierde el orden real de ejecución en pantalla. El alumno que hace la vuelta 1
de los tres ejercicios ahora tiene que cambiar de pestaña tres veces para
anotarla, y no hay ningún lugar donde ver "vuelta 2" de un vistazo. Es
exactamente lo que el diseño de biseries quiso evitar. Se hace igual porque el
cliente lo pidió.

A cambio: cada ejercicio recupera su objetivo, su fecha de última vez y su
tabla con encabezado propio (`REPS` o `SEG`, ya no el rótulo mezclado
`REPS/SEG` que salía cuando el grupo mezclaba medidas), y las series desparejas
dejan de ser un caso borde — cada tabla tiene las suyas y listo.

### Punto de pendiente en la pestaña

Como el ejercicio 2 y 3 ahora están escondidos, un alumno puede no enterarse de
que existen y terminar el entrenamiento sin haberlos tocado. Las reps vienen
precargadas con el objetivo, así que esas series se guardarían igual, con peso
0 y sin que nadie lo note.

Mitigación: un punto en el botón de la pestaña cuando a ese ejercicio le falta
algo. "Falta" es que alguna de sus series tenga vacío el campo de carga
(reps, o minutos y segundos) o —salvo que sea `sinPeso`— el de kilos. Se apaga
solo cuando se completa.

No bloquea nada: `guardarSesionAction` sigue aceptando un día a medio cargar,
como hoy.

## Arquitectura

### `TablaSeriesEjercicio.tsx` (nuevo)

La grilla `Serie | carga | Últ. vez | Hoy` con su encabezado y una fila por
serie, extraída tal cual de `RegistrarEntrenamiento` (líneas 268-334). Hoy es
el cuerpo de la tarjeta suelta; ahora también es el cuerpo de cada panel del
grupo, así que deja de poder vivir inline en un solo llamador.

Recibe el ejercicio, el `Record` de valores, el último registro y el
`onCambiarValor`. No incluye la línea de "Objetivo · Última vez" de arriba:
esa la pone cada llamador, porque en el grupo ya viene dentro de la franja.

### `SelectorEjercicioGrupo.tsx` (crece)

Sigue siendo el dueño del `useState` de la pestaña activa y de la tira de
botones. Su `FranjaEjercicio` interna pasa a ser el panel completo (franja +
tabla + RPE), así que el componente recibe ahora también `valores`,
`detalleEjercicio`, `comentariosAbiertos` y los tres callbacks de cambio.

**Se dibujan todos los paneles, siempre**; los inactivos van con
`className="hidden"`. Ver abajo.

El early-return de "ningún ejercicio tiene media → apilar las franjas" se cae:
el selector ya no es un lujo para ahorrar altura de video, es la única forma de
llegar a los campos del segundo ejercicio. Las pestañas se muestran siempre.

### `GrupoAlternado.tsx` (achica)

Pierde la tabla de vueltas y el loop de RPE. Queda con el `fieldset`, los
inputs ocultos por ejercicio (`ejercicio-`, `porLado-`, `tipoMedida-`, …), el
encabezado y el selector. `cantidadDeVueltas` se sigue usando para el
encabezado; `etiquetaColumnaCarga` deja de importarse acá (el rótulo ahora lo
pone cada tabla).

### Por qué los paneles inactivos se ocultan y no se desmontan

El formulario se envía con `FormData` nativo desde el DOM: `guardarSesionAction`
parsea las claves `peso-<id>-<n>` y `reps-<id>-<n>` de lo que efectivamente se
renderizó. Un panel desmontado no manda nada, y el alumno perdería los kilos que
cargó en la pestaña 2 al volver a la 1.

Un input con `display:none` sí entra en el `FormData`, y de paso queda fuera del
orden de tabulación y del lector de pantalla. Es el mismo truco que ya usa el
`<textarea>` de comentario del `BloqueRpe` cuando el acordeón está cerrado.

Las dos alternativas se descartaron: espejar los paneles ocultos en
`<input type="hidden">` duplicaría la convención de nombres que hoy vive en un
solo lugar, y armar el `FormData` a mano en el submit obligaría a rehacer el
envío de la tarjeta suelta, que anda bien.

## Casos borde

- **Series desparejas** (uno con 4, otro con 3): cada tabla muestra las suyas.
  Deja de existir la vuelta con un solo renglón.
- **Ejercicio `sinPeso`**: su columna de kilos sigue deshabilitada, y su
  pestaña nunca muestra el punto por los kilos.
- **Ejercicio `alFallo`**: arranca con las reps vacías a propósito, así que su
  pestaña arranca con el punto prendido. Es correcto: hay algo para escribir.
- **Ningún ejercicio con media**: las pestañas aparecen igual (ver arriba).
- **Vista previa del profe**: los botones siguen siendo
  `<span role="button">` por el `<fieldset disabled>`. No cambia.

## Lo que no cambia

El encabezado del grupo, `guardarSesionAction`, los nombres de los campos,
`lib/agrupamiento.ts`, `PlanSoloLectura`, y todo el admin.

## Verificación

No hay jsdom ni testing-library en el proyecto (vitest corre sólo lógica pura),
y el cambio no agrega lógica que valga aislar. Va con `tsc --noEmit`, `eslint`,
`next build` y la suite existente en verde, más prueba a mano:

1. Triserie con videos: tres pestañas; tocar `2` cambia video, objetivo y la
   tabla de series.
2. Cargar kilos en la pestaña 1, ir a la 2 y volver: los kilos siguen ahí.
3. Cargar todo y terminar el entrenamiento: los tres ejercicios llegan con sus
   series y sus kilos (verificable en el historial).
4. El punto: prendido al abrir, se apaga al completar los kilos de esa pestaña.
5. Biserie con un ejercicio por tiempo y otro por reps: cada tabla con su
   rótulo propio.
6. Biserie sin ningún video: las pestañas aparecen igual.
7. Vista previa del profe: se puede cambiar de pestaña y abrir las demos.
8. Teclado: Tab llega a los botones y no entra a los campos de las pestañas
   ocultas.
