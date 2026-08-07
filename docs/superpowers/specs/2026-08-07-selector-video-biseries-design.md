# Selector de video demostrativo en biseries y triseries

En un grupo alternado, los videos de demostración dejan de apilarse uno debajo
del otro: un selector numérico elige qué ejercicio del grupo se está mirando, y
se muestra uno solo por vez.

## Situación actual

`GrupoAlternado` (`app/entrenamientos/GrupoAlternado.tsx`) arma la tarjeta de
una biserie/triserie/circuito en cuatro secciones: encabezado, una **franja por
ejercicio**, la tabla de vueltas y los bloques de RPE.

La sección 2 (líneas 78-126) recorre el grupo y por cada ejercicio dibuja
nombre, observaciones, objetivo, "última vez" y su `CarruselDemo`. Con dos o
tres ejercicios, eso son dos o tres visores de video apilados, y la tabla de
vueltas —que es lo que el alumno realmente usa mientras entrena— queda empujada
muy abajo.

Es el único lugar donde pasa: en la tarjeta de ejercicio suelto de
`RegistrarEntrenamiento` hay un solo carrusel, y `PlanSoloLectura` no muestra
media.

## Qué se construye

Un selector arriba de la franja. Cada botón corresponde a un ejercicio del
grupo, numerado (`1`, `2`, `3`), y muestra **la franja completa de ese
ejercicio**: nombre, observaciones, objetivo, "última vez" y su carrusel. El
nombre del que está activo queda a la vista porque es parte de la franja.

Se eligió mover la franja entera y no sólo el video: mover únicamente el visor
dejaría los encabezados apilados igual y el ahorro de altura sería mucho menor.

### El costo aceptado

El objetivo del ejercicio que no está seleccionado queda escondido detrás de su
pestaña, y la tabla de vueltas no lo repite (sólo muestra el nombre). Es un tap
para verlo. Se decidió así a sabiendas.

Mitigación descartada por ahora: sumar el objetivo a cada fila de la tabla de
vueltas. Agranda filas que en mobile ya tienen cuatro columnas apretadas.

## Arquitectura

Componente nuevo `app/entrenamientos/SelectorEjercicioGrupo.tsx`, que se lleva
la sección 2 de `GrupoAlternado` y le agrega el estado del selector.
`GrupoAlternado` queda ~45 líneas más corto y con una responsabilidad menos: se
sigue ocupando del encabezado, las vueltas y el RPE.

Recibe el `grupo`, los `ultimosRegistros` y el `onAmpliarMedia` que ya viajan
hasta ahí, y no devuelve nada hacia arriba: la pestaña activa es asunto suyo.

### Estado

Un `useState(0)` local. No persiste entre recargas ni se comparte entre grupos:
cada biserie de la pantalla arranca en su primer ejercicio.

### Los botones NO pueden ser `<button>`

`RegistrarEntrenamiento.tsx:390` envuelve la pantalla del alumno en un
`<fieldset disabled>` cuando es la vista previa del profe, para que no se pueda
cargar nada. Un `<button>` adentro de eso queda deshabilitado y no responde al
click, así que el profe no podría cambiar de pestaña para revisar el segundo
video de la biserie que acaba de armar.

Van como `<span role="button" tabIndex={0} aria-pressed>` con Enter/Espacio
replicados a mano — exactamente el mismo motivo y la misma solución que
`CarruselDemo` (ver su comentario de cabecera).

Se usa `aria-pressed` y no `role="tab"`/`role="tablist"` a propósito: es el
patrón que ya usa el selector de días del dashboard
(`EntrenamientoDashboard.tsx:236`), y un tablist honesto pediría navegación con
flechas que en 2-3 opciones táctiles no aporta nada.

### Estilo

El botón activo va `bg-blue text-ink`; los inactivos, `bg-surface text-body`.
Son los mismos tokens del número de vuelta que ya vive en la tarjeta, así el
selector no introduce vocabulario visual nuevo.

## Casos borde

- **Un ejercicio del grupo sin media**: la pestaña existe igual, porque ahora
  carga el nombre y el objetivo y no sólo el video. Simplemente no se dibuja el
  carrusel en esa (`CarruselDemo` ya devuelve `null` con media vacía).
- **Ningún ejercicio del grupo con media**: no se muestra el selector y las
  franjas se apilan como hoy. Sin video que ahorrar, las pestañas serían costo
  puro: esconderían el objetivo del segundo ejercicio a cambio de nada.
- **Un ejercicio con varias fotos/videos**: no cambia. Dentro de la pestaña
  sigue el carrusel horizontal de siempre.

## Lo que no cambia

El encabezado de la tarjeta, la tabla de vueltas, los bloques de RPE, y el
ampliar a pantalla completa (sigue subiendo por `onAmpliarMedia`). Nada del
admin, ni `PlanSoloLectura`, ni `lib/agrupamiento.ts`.

## Verificación

`lib/agrupamiento.ts` es el único módulo con tests de esta feature y no se
toca; el cambio no agrega lógica pura, así que no se agregan tests. Va con
`tsc --noEmit`, `eslint`, `next build` y la suite existente en verde, más
prueba a mano:

1. Biserie con video en los dos ejercicios: aparece el selector, se ve un solo
   video, tocar `2` cambia nombre, objetivo y video.
2. Triserie: tres botones.
3. Biserie con video en uno solo: dos pestañas, una sin carrusel.
4. Biserie sin ningún video: no aparece el selector, las dos franjas apiladas.
5. **Vista previa del profe** (`ModalVistaPreviaDia`, dentro del `fieldset
   disabled`): el selector cambia de pestaña y las demos siguen abriéndose.
6. Teclado: Tab llega a los botones, Enter y Espacio cambian de pestaña.
