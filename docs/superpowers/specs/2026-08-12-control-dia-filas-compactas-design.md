# ControlDia: filas compactas con tinte de RPE

**Fecha:** 2026-08-12
**Componente:** `app/admin/entrenamientos/alumnos/[id]/ControlDia.tsx`

## Problema

En el panel de admin, el resumen del entrenamiento de un alumno muestra cada
ejercicio como una tarjeta vertical centrada (`flex flex-col items-center`,
líneas 101-160). Ocupa ~150px de alto por ejercicio, así que un bloque de 4
ejercicios se come ~600px y hay que scrollear para ver un día completo.

El problema real no es el alto: es el **centrado**. Sin un borde izquierdo fijo,
el ojo no puede bajar en línea recta comparando ejercicios — hay que releer cada
tarjeta entera. Comparar el RPE de 4 ejercicios entre sí es innecesariamente
lento.

## Objetivo

Que el profe pueda leer de un vistazo cómo le fue al alumno en todo el día, sin
scroll y sin releer.

## Diseño

Cada ejercicio pasa de tarjeta centrada a **una fila horizontal alineada a la
izquierda**, con el fondo teñido del color del RPE.

### Desktop (≥768px)

Grid de tres zonas por fila:

```
┌────────────────────────────────────────────────────────────────────────┐
│ Rotación de tórax ⌄   objetivo 2×8   [0kg×8] [0kg×8]   🙂 RPE 4/10 · Moderado │
└────────────────────────────────────────────────────────────────────────┘
  nombre (ink, bold)    objetivo (body)  series          RPE (body, derecha)
```

`grid-cols-[minmax(11rem,18rem)_1fr_auto]`:

- **Columna 1** — nombre + botón `?` de demo + `objetivo 2×8` debajo. Ancho
  acotado a un rango para que las cajas de series arranquen a la misma `x` en
  todas las filas (es lo que hace que se lean como columna). Los nombres largos
  envuelven a dos líneas dentro de la columna en vez de estirar la fila.
- **Columna 2** — las cajas de series, `flex flex-wrap`, alineadas a la
  izquierda. Una caja por serie **cargada**, no por serie planificada (se
  mantiene el comportamiento actual).
- **Columna 3** — carita + `RPE 4/10 · Moderado`, pegado a la derecha
  (`justify-self-end`). Segunda columna de escaneo.

### Mobile (<768px)

La fila se parte en dos renglones, sin volver a centrar nada:

```
┌────────────────────────────────┐
│ Rotación de tórax ⌄   🙂 RPE 4 │
│ objetivo 2×8  [0kg×8] [0kg×8]  │
└────────────────────────────────┘
```

- Renglón 1: nombre a la izquierda, RPE a la derecha.
- Renglón 2: `objetivo` seguido de las cajas de series, que envuelven si no
  entran.
- El RPE pierde la descripción (`· Moderado`) y queda solo carita + número: el
  tinte de fondo ya comunica lo mismo y la palabra se come el ancho.

### Tinte de RPE

Fondo de la fila: el color de `CARA_RPE[rpe].color` al **40%** sobre
`surface-high`.

```
color-mix(in srgb, {CARA_RPE[rpe].color} 40%, var(--color-surface-high))
```

Se agrega un helper `colorTinteRpe(valor: number): string` en `lib/rpe.ts` en vez
de armar el string inline en el JSX, para que el 40% viva en un solo lugar.

**Contraste (obligatorio).** Los colores del degradé RPE al 40% dan estos
contrastes contra los tokens de texto del sistema:

| texto | tinte verde (RPE 1-4) | tinte amarillo (RPE 5-6) |
|---|---|---|
| `ink` #f2f5fb | 6.9:1 ✅ | 5.9:1 ✅ |
| `body` #cbd1da | 4.8:1 ✅ | 4.4:1 ⚠️ |
| `muted` #8e96a2 | 2.4:1 ❌ | 2.2:1 ❌ |

Por eso: **dentro de la fila teñida no se usa `muted`**. El nombre va en `ink`,
todo el resto (`objetivo`, texto del RPE, comentario) en `body`. El caso
amarillo con `body` queda en 4.4:1, apenas por debajo del piso — aceptable para
texto secundario no crítico, pero no bajar de ahí.

Las cajas de series mantienen `bg-surface` (#0f1927), más oscuro que cualquier
tinte, así que se leen como huecos hundidos sobre el color. Se les saca el borde
`surface-high`: sobre el tinte ya no hace falta.

### Comentario del alumno

Cuando `registrado.comentario` tiene contenido, la fila crece **un renglón
adicional** dentro del mismo bloque teñido: cursiva, `body`, alineado a la
izquierda, arrancando en la columna del nombre. Las filas sin comentario quedan
en una sola línea.

Se descartó esconderlo detrás de un ícono: un comentario tipo "me dolió el
hombro" es exactamente lo que el profe no puede pasar por alto.

### Estado sin registrar

Si el alumno no cargó el ejercicio, la fila queda **sin tinte** (`surface-high`
pelado) con el texto "Todavía no registró este ejercicio" en el lugar de las
series. Sin tinte es importante: un vacío no puede confundirse con un RPE bajo
(que también sería verdoso).

## Fuera de alcance

- El `<details>` colapsable por bloque se mantiene como está.
- El bloque "Cómo se sintió ese día" (comentario de la sesión completa, línea
  169) no se toca.
- El agrupamiento de biseries/triseries en ControlDia sigue pendiente y es un
  trabajo aparte.

## Riesgo asumido

`DESIGN.md:183` dice "Don't reintroducir un segundo color de acento". El degradé
RPE ya era una excepción sancionada, pero acotada a un trazo chico (la carita).
Llevarlo a un fondo del 40% en cada fila lo convierte en una superficie
prominente del panel. Es una decisión explícita del dueño del producto,
priorizando velocidad de lectura en una pantalla interna de admin sobre la
consistencia de marca. Queda acotado a `ControlDia` — no es precedente para el
lado del alumno ni para las pantallas públicas.

Al mergear conviene actualizar la sección de excepciones de `DESIGN.md` para que
el documento no contradiga al código.
