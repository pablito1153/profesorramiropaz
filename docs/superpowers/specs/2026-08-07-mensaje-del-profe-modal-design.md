# Mensaje del profe como modal

El mensaje que el profe deja para el período pasa de ser una tira plegable en el
dashboard a un modal que se abre solo la primera vez que el alumno entra, y que
después queda accesible desde el menú de navegación.

## Situación actual

`MensajeDelProfe` (`app/entrenamientos/EntrenamientoDashboard.tsx:56-90`) es una
sección plegable arriba del dashboard. Arranca abierta y, al cerrarse, guarda en
`localStorage` **el texto** cerrado, no un booleano: cuando el profe escribe otra
cosa deja de coincidir y la nota se vuelve a abrir sola, sin necesidad de una
columna de "visto" en la base.

Eso funciona, pero es por dispositivo: el mismo alumno la ve abierta de nuevo en
el celular después de haberla cerrado en la compu.

El texto vive en `alumnos.mensaje_periodo`. Lo escribe el profe junto con las
fechas del período (`actualizarPeriodoAction`,
`app/admin/entrenamientos/alumnos/actions.ts:109`) y `crearNuevoPeriodo` lo
archiva en `periodos_archivados.mensaje` y lo deja en `null` al abrir un período
nuevo (`lib/periodos.ts:115` y `:146`).

## Qué se construye

1. El mensaje se muestra como **modal**, que se abre solo la primera vez que el
   alumno entra al dashboard con un mensaje que todavía no vio.
2. Cerrado el modal, el mensaje **no queda en el dashboard**: la tira plegable
   desaparece.
3. Queda un item **"Mensaje del profe"** en el nav del alumno que lo reabre
   cuando quiera.
4. El "ya lo vio" se guarda **por alumno en la base**, no por dispositivo.

## Modelo de datos

Una columna nueva:

```sql
alter table alumnos add column mensaje_periodo_visto text;
```

Guarda **el texto visto**, no un timestamp ni un booleano. El modal se auto-abre
si y solo si:

```
mensaje_periodo is not null  and  mensaje_periodo <> mensaje_periodo_visto
```

Es el mismo truco que hoy vive en `localStorage`, movido a la base. La razón de
preferirlo a un `mensaje_periodo_visto_en timestamptz` es que **no hay nada que
limpiar en ningún lado**:

- Con un timestamp habría que ponerlo en `null` en `actualizarPeriodoAction`, y
  encima solo si el mensaje cambió — ese action guarda fechas, semanas, meta y
  mensaje todo junto, así que "el profe corrigió la meta" no debería hacer
  reaparecer el modal. Habría que leer el mensaje previo y comparar.
- También habría que acordarse de limpiarlo en `crearNuevoPeriodo`.

Con el texto, la comparación se autocorrige sola. Y el período nuevo queda
cubierto de rebote, porque `crearNuevoPeriodo` ya pone `mensaje_periodo: null` y
sin mensaje no hay modal.

### Migración

Una sola sentencia, sin backfill. Como la columna arranca en `null` y los
mensajes vigentes no lo son, el día del deploy **cada alumno con mensaje cargado
va a ver el modal una vez**. Es el estreno de la función: correcto.

Las migraciones de este proyecto no se versionan en el repo — se aplican
directo sobre Supabase antes de pushear el código que las usa.

## Arquitectura

El modal vive en **`NavEntrenamientos`**, no en la página. El nav ya está en
`app/entrenamientos/layout.tsx`, que ya llama a `getAlumnoActual()`, así que el
mensaje ya está disponible ahí; y el nav ya tiene la maquinaria de modales
(`ModalAbierto`, `abrirModal`, el reseteo al navegar). Un solo dueño y un solo
estado para los dos casos —auto-abrir y reabrir desde el menú— en vez de dos
modales iguales en dos lugares.

### Flujo

- **`lib/alumnos.ts`** — suma `mensaje_periodo_visto` al `select` y expone
  `mensajePeriodoVisto: string | null` en el tipo `Alumno`.
- **`app/entrenamientos/layout.tsx`** — le pasa a `NavEntrenamientos` el texto
  (`mensajePeriodo`) y el booleano
  `mensajeSinVer = alumno.mensajePeriodo !== null && alumno.mensajePeriodo !== alumno.mensajePeriodoVisto`.
- **`NavEntrenamientos`** — `ModalAbierto` suma `"mensaje"`. Item nuevo en
  `ItemsNav` que abre el modal, y auto-apertura en el dashboard (abajo).
- **`marcarMensajeVistoAction(mensaje: string)`** en
  `app/entrenamientos/actions.ts` — resuelve el alumno con `getAlumnoActual()` y
  escribe `mensaje_periodo_visto` con `supabaseAdmin`, filtrando por **ese** id,
  nunca por un id que venga del cliente.
- **`page.tsx` y `EntrenamientoDashboard`** — se desentienden del tema: se va el
  prop `mensajePeriodo`, el componente `MensajeDelProfe` y todo el mini-store de
  `localStorage` (`EntrenamientoDashboard.tsx:22-90`).

### Por qué la escritura va con `supabaseAdmin`

`alumnos` tiene una sola policy de RLS: `SELECT` con `auth.uid() = id`. El
alumno no puede escribir su propia fila, y no queremos darle `UPDATE` sobre ella
solo para esto — habría que además restringir qué columnas puede tocar. El
server action con service role, scopeado por el id de la sesión, es más acotado
y no necesita migración de policies.

El action recibe el texto como argumento y no lo relee de la base, para no
marcar como visto una nota que el profe cambió entre que la página se renderizó
y el alumno tocó "Entendido".

No lleva `revalidatePath`: `getAlumnoActual()` es dinámico (depende de la
cookie), así que la próxima carga real lee el valor fresco igual.

### Auto-apertura, solo en el dashboard

En las otras páginas del alumno (Historial, Mis datos) el mensaje es irrelevante
y no debe interrumpir.

No alcanza con el valor inicial del `useState`: el nav vive en el layout y **no
se remonta** al navegar entre `/entrenamientos`, `/historial` y `/cuestionario`
(ver el comentario en `NavEntrenamientos.tsx:39-45`). Un alumno que entra
directo a Historial y después va al dashboard por el menú no vería nada hasta la
próxima carga real de la página.

Se resuelve durante el render, con el mismo patrón que el archivo ya usa para
cerrar el drawer al navegar:

```tsx
const [yaSeAutoAbrio, setYaSeAutoAbrio] = useState(false);

if (pathname !== pathnamePrevio) {
  setPathnamePrevio(pathname);
  setMobileAbierto(false);
  setModal(null);
}
if (mensajeSinVer && pathname === "/entrenamientos" && !yaSeAutoAbrio) {
  setYaSeAutoAbrio(true);
  setModal("mensaje");
}
```

El orden importa: en la navegación *hacia* el dashboard los dos bloques corren
en el mismo render, y el segundo pisa el `null` del primero.

`yaSeAutoAbrio` es lo que evita que cerrar el modal lo vuelva a abrir en el
render siguiente (la condición seguiría siendo verdadera, porque `mensajeSinVer`
viene del server y no se recalcula) y que volver al dashboard más tarde en la
misma sesión lo repita.

### Item del menú

`MessageSquare`, texto "Mensaje del profe", primero de la lista de `ItemsNav`
(es lo más "de ahora" que hay ahí). **Solo se renderiza si hay mensaje cargado**;
si el profe no escribió nada, el item no existe.

A diferencia de la auto-apertura, el item está disponible en todas las páginas
del alumno: es justamente la salida para releer la nota.

### Modal

`ModalMensajeDelProfe`, en el mismo archivo, siguiendo el molde de
`ModalRecomendaciones` (`NavEntrenamientos.tsx:243`) y no el de
`components/useConfirm.tsx`: mismo backdrop `z-[70]`, misma X arriba a la
derecha, mismo `w-[min(90vw,26rem)]`, mismo cierre con Escape y con click en el
backdrop. Adentro: ícono `MessageSquare`, título "Mensaje del profe", el texto
con `whitespace-pre-line`, y un botón "Entendido".

Al cerrar (por el botón, la X, Escape o el backdrop) el modal se oculta al toque
y el action se dispara en segundo plano, sin esperar la respuesta. Si la
escritura falla, el alumno ya siguió con lo suyo y a lo sumo lo vuelve a ver la
próxima vez — preferible a bloquearle la pantalla con un spinner.

El disparo va guardado por un flag `yaSeMarco`: se escribe una sola vez por
carga de página, y solo si `mensajeSinVer` es verdadero. Sin el flag, cerrar el
modal después de reabrirlo desde el menú mandaría otra escritura idéntica —
inofensiva, porque el valor es el mismo, pero al pedo.

### Refactor acotado

Los tres modales del nav —recomendaciones, contraseña y ahora mensaje— repiten
el mismo bloque de Escape + backdrop + X + animación. Con el tercero se
justifica extraer un `ModalNav` que reciba `titulo`, `icono` y `children`, y
envuelva a los tres. Saca ~40 líneas repetidas, dentro de un archivo que la
tarea toca igual.

## Manejo de errores

- Sin mensaje cargado (`mensaje_periodo is null`): no hay modal ni item de menú.
- Alumno dado de baja o sin sesión: el layout no monta el nav
  (`layout.tsx:29`), así que no hay modal.
- `marcarMensajeVistoAction` sin sesión o sin `supabaseAdmin`: devuelve sin
  hacer nada. El alumno no ve error; el modal reaparecerá la próxima vez.

## Verificación

Los tests del repo son unitarios sobre funciones puras en `lib/`. Acá no hay
lógica que dé para eso —es una comparación de strings—, así que no se agregan
tests: la verificación es `tsc` + lint, y a mano en el navegador contra la base
real, sin escribir nada más que la marca de visto.

Recorrido manual:

1. Con un mensaje cargado y `mensaje_periodo_visto` en `null`, entrar a
   `/entrenamientos`: el modal se abre solo.
2. Cerrarlo y recargar: no vuelve.
3. Abrirlo desde el item del menú: se ve la misma nota.
4. Entrar a `/entrenamientos/historial` con un mensaje sin ver: **no** se abre
   solo; navegar de ahí al dashboard: ahí sí.
5. Cambiar el mensaje desde el panel de admin: vuelve a auto-abrirse.
6. Guardar el período cambiando solo la meta, sin tocar el mensaje: **no**
   reaparece.
7. Alumno sin mensaje cargado: no aparece el item en el menú.

## Fuera de alcance

- Notificaciones o badges de "tenés un mensaje nuevo" en el nav.
- Mostrar el mensaje del período vigente en la pantalla de Historial (ahí siguen
  apareciendo solo los de períodos ya archivados,
  `PeriodosAnteriores.tsx:43`).
- Borrar la columna vieja o migrar lo que ya haya en `localStorage`: la clave
  `mensaje-periodo-cerrado` simplemente queda huérfana en los navegadores que la
  tengan.
