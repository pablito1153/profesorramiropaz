# Creador de plantillas

La página de Plantillas pasa a ser el lugar donde el profe crea y edita sus
plantillas, sin tener que entrar a un alumno. Reusa el editor de rutinas ya
existente: la única diferencia entre "crear desde cero" y "crear desde otra
plantilla" es el estado inicial del borrador.

## Problema

Hoy las plantillas de día sólo nacen desde el constructor de rutinas de un
alumno ("Guardar día como plantilla"). Para armar una plantilla nueva hay que
entrar a un alumno, armarle el día, guardarlo como plantilla y después
deshacer lo que le tocaste. Las plantillas de bloque sí se crean desde la
página, pero con un formulario inline que sólo pide el nombre y después se
cargan los ejercicios de a uno con un `select`, sin arrastre, sin biseries y
sin ver el catálogo.

## Alcance

- Modal "Crear nueva plantilla" con dos pasos: **tipo** (bloque / día) y
  **origen** (desde cero / desde otra plantilla).
- Editor de plantillas en ruta propia, reusando el editor de rutinas.
- Editar una plantilla existente en su lugar (sobrescribe).
- Duplicar una plantilla existente (crea una nueva, la original queda intacta).
- Se elimina la edición inline de ejercicios de las plantillas de bloque: pasa
  a haber un solo camino para editar.

Fuera de alcance: cambiar cómo se aplican las plantillas dentro del
constructor de un alumno, y cambiar el esquema de la base.

## Arquitectura

### La extracción

`ConstructorRutina.tsx` (1400 líneas) ya recibe su estado inicial
(`bloquesIniciales`) y su estado interno (`BloqueBorrador[]`) no sabe nada de
alumnos. Lo acoplado son los bordes: el `<form>` que guarda, los botones de
alumno y el encabezado.

Se extrae el cuerpo a `constructor/EditorBloques.tsx` y quedan dos cáscaras
finas encima:

| Componente | Responsabilidad |
|---|---|
| `EditorBloques` | Arrastre, huecos, agrupamiento/biseries, cajón de ejercicios, `BloqueRutina`, modales de demo y de series, tarjeta flotante, "Nuevo bloque", contador. No sabe qué se está editando ni cómo se guarda. |
| `ConstructorRutina` | Rutina de un alumno: `<form>` + `guardarRutinaDiaAction`, Nombrar día, Duplicar a otras semanas, Guardar día como plantilla. |
| `EditorPlantilla` | Plantilla: `<form>` + `guardarPlantillaAction`, input de nombre. |

`EditorBloques` recibe el borrador de forma controlada:

```ts
bloques: BloqueBorrador[]
setBloques: Dispatch<SetStateAction<BloqueBorrador[]>>
```

Con esa firma, los ~15 `setBorrador(prev => …)` que ya existen se mudan sin
tocar el cuerpo de ninguno.

Props que adaptan el editor a cada caso:

- `encabezado?: ReactNode` — el selector de semana/día, o el input de nombre.
- `titulo: ReactNode` — "Semana 2 · Día 3" o el nombre de la plantilla.
- `acciones?: ReactNode` — botones extra del header (los de alumno).
- `maxBloques?: number` — con `1` esconde "Nuevo bloque" y la zona de soltar
  al final, e ignora los drops de tipo `nuevo-bloque`.
- `nombreBloqueEditable?: boolean` — en modo bloque el nombre del bloque sale
  del nombre de la plantilla, así que su selector no se dibuja.
- `onPlantillaCreada?` — si no viene, el botón "guardar bloque como plantilla"
  de cada bloque no se dibuja (dentro del editor de plantillas no tiene
  sentido).
- `entrenados` — `[]` cuando no hay alumno; el cajón ya omite las secciones
  vacías.

`BarraGuardado` se mueve a `constructor/BarraGuardado.tsx` y la usan los dos.
Sigue disparando el submit por `form={formId}`, así que ambos editores guardan
con `useActionState` sobre un `<form>`, igual que hoy.

### La ruta

`/admin/entrenamientos/plantillas/editor`, bajo el layout de admin, así hereda
navegación, ancho completo y botón de volver sin CSS nuevo.

| URL | Estado inicial | Al confirmar |
|---|---|---|
| `?tipo=dia` | vacío | crea |
| `?tipo=dia&desde=<id>` | copia de esa plantilla, nombre `"X (copia)"` | crea una **nueva** |
| `?tipo=dia&id=<id>` | esa plantilla | sobrescribe esa |
| ídem con `?tipo=bloque` | | |

`desde` nunca llega al guardado. La plantilla se carga y se vuelca en el
borrador con `id: null` en todo — la misma conversión que ya hace
`aplicarPlantillaDia`. La original no queda referenciada por nada, así que es
inalcanzable desde el editor: no es una regla que haya que respetar, es que no
hay por dónde tocarla.

`tipo` inválido o `id`/`desde` inexistente → `redirect` a la lista.

La página es un Server Component que carga catálogo, recientes, más
utilizados y las dos listas de plantillas (mismo `Promise.all` que la página
de alumno) y los baja como props. `searchParams` es una `Promise`, como en
`app/admin/login/page.tsx`.

### Guardado

Una sola action nueva en `plantillas/actions.ts`:

```
guardarPlantillaAction(state, formData)
  tipo: "bloque" | "dia"
  plantillaId?: string      // ausente = crear
  nombre: string
  borrador: string          // serializarBorrador(), mismo formato que el día
```

Reusa `parsearBorrador` tal cual está y despacha:

| tipo | plantillaId | función |
|---|---|---|
| dia | — | `crearPlantillaDiaDesdeBloques` (ya existe) |
| dia | sí | `reemplazarPlantillaDia` (nueva) |
| bloque | — | `crearPlantillaDesdeEjercicios` (ya existe) |
| bloque | sí | `reemplazarPlantilla` (nueva) |

En modo bloque se guarda `bloques[0].ejercicios` y el nombre de la plantilla;
`maxBloques={1}` garantiza que no haya un segundo bloque, y la action valida
igual (más de un bloque con ejercicios → error).

Devuelve `{ ok: true, id, plantilla }`. El editor actualiza su referencia y su
`plantillaId` con esa respuesta, así el segundo "Confirmar" sobrescribe en vez
de crear una plantilla duplicada.

### Base de datos

**Sin migraciones.** Verificado contra el esquema real:

- `plantilla_ejercicios.plantilla_id` → `plantillas` : `ON DELETE CASCADE`
- `plantilla_dia_bloques.plantilla_dia_id` → `plantillas_dia` : `CASCADE`
- `plantilla_dia_ejercicios.plantilla_dia_bloque_id` → `plantilla_dia_bloques` : `CASCADE`

Las dos funciones nuevas reemplazan por borrado y reinserción:

```
reemplazarPlantillaDia(id, nombre, bloques)
  update nombre → delete plantilla_dia_bloques (cascadea los ejercicios)
  → reinserta bloques y ejercicios
reemplazarPlantilla(id, nombre, ejercicios)
  update nombre → delete plantilla_ejercicios → reinserta
```

El armado de filas se comparte con las funciones de creación (helper
extraído), para que crear y reemplazar no se puedan desincronizar.

Esto es seguro porque **una plantilla nunca es referenciada**: al aplicarla en
el constructor se copia con `id: null` en cada bloque y ejercicio. Editar o
borrar una plantilla no puede tocar la rutina de ningún alumno.

Se eliminan, ya sin uso: `agregarEjercicioPlantilla`,
`editarEjercicioPlantilla`, `eliminarEjercicioPlantilla` y sus tres actions.

### La página de Plantillas

Hoy cada lista se carga sola con su `useEffect` + spinner. Pasan a cargarse en
el servidor y bajar por props a un `PanelPlantillas` que tiene las dos listas
y el modal — el modal necesita esos datos igual para el selector de "desde
otra plantilla", así que sale gratis y se van dos bloques de fetch duplicado.

Las filas de bloque y de día quedan simétricas: vista previa de sólo lectura y
las acciones **Editar · Duplicar · Renombrar · Borrar**. "Duplicar" entra al
mismo editor que "desde otra plantilla", sólo que desde la fila.

## Modal

Título "Crear nueva plantilla". Dos pasos, con volver al primero:

1. **¿Qué tipo?** — Plantilla de bloque (un grupo de ejercicios) / Plantilla de
   día (varios bloques).
2. **¿Cómo?** — Desde cero / Desde otra plantilla.

Si elige "desde otra", un tercer paso lista las plantillas de esa familia
(nombre + cantidad de ejercicios) con buscador si hay muchas. Elegir una
navega al editor. Si esa familia está vacía, la opción se muestra
deshabilitada con el motivo.

Cierra con Escape, click fuera y botón. Sin plantillas todavía, la página
muestra el estado vacío con el mismo botón "Nueva plantilla".

## Errores

- Nombre vacío al confirmar → error inline, no se envía.
- Plantilla de día sin ningún ejercicio → error del servidor, igual que hoy.
- `id` inexistente al abrir el editor → redirect a la lista.
- Fallo de red al guardar → mensaje en la `BarraGuardado`, el borrador se
  conserva.
- Salir con cambios sin guardar → el `beforeunload` que ya existe en el
  editor, ahora compartido.

## Testing

- `lib/agrupamiento.test.ts` sigue verde (no se toca esa lógica).
- Tests nuevos en Vitest para la conversión plantilla → borrador: que
  `desde` produzca `id: null` en todos los bloques y ejercicios (la garantía
  de que nunca se pisa la original) y que preserve orden, agrupamiento,
  `porLado`, `tipoMedida` y `sinPeso`.
- Verificación manual, con el constructor de un alumno primero: que arrastre,
  agrupar/desagrupar, aplicar plantilla y guardar sigan idénticos después de
  la extracción.

## Riesgo

Mover 1400 líneas con un sistema de arrastre por punteros adentro. Se mitiga
haciendo la extracción mecánica, sin cambios de comportamiento, en un commit
propio, y verificando el constructor de alumno antes de construir nada nuevo
encima.

El profe está usando la app en producción: se trabaja en `main` local y no se
publica hasta que la verificación manual pase.
