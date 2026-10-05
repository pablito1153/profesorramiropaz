# Notificaciones del panel admin: entrenamiento completado

Fecha: 2026-10-05. Versión de la app al subirlo: 2.14.

## Objetivo

Que el profe se entere enseguida de lo que hacen sus alumnos sin tener que entrar alumno por alumno. Una campana en el panel admin junta los avisos; el primero es "un alumno terminó su entrenamiento", con una preview del comentario si dejó alguno.

El sistema es genérico: una tabla de notificaciones con `tipo` y `datos`, y un registro de tipos en el código. `entrenamiento_completado` es el único tipo por ahora; sumar otro es agregarlo al registro, al CHECK de la tabla y al lugar del código que lo dispara.

**Éxito:** un alumno termina su entrenamiento y, sin recargar, la campana del profe responsable suma uno. Al tocar la notificación el profe cae en ese día del alumno, en modo control, viendo series, RPE y comentarios.

## Fuera de alcance

- Página de "ver todas": la campana muestra las 20 más recientes.
- Notificaciones push al celular o por mail.
- Borrado automático de notificaciones viejas (el volumen es chico: ~270 sesiones en total hasta hoy).
- Aislar el resto del panel por `owner_admin_id`. Hoy cualquier admin ve a todos los alumnos (lecturas server-side con `supabaseAdmin`); eso no cambia. Lo único aislado por dueño es la notificación en sí.
- Sonido, vibración o toast al llegar una notificación: alcanza con el badge.

## Decisiones

| Tema | Decisión |
|---|---|
| Qué cuenta como comentario | El comentario general de la sesión **y** los comentarios por ejercicio. También el comentario del resultado de un bloque AMRAP/EMOM (decidido al implementar: es un comentario del alumno sobre ese tramo y no debería perderse). |
| Preview | El comentario general si hay; si no, el primer comentario de ejercicio o bloque en el orden del plan, como `Sentadilla: me molestó la rodilla` (o `AMRAP final: me costó`). |
| Cuentas `es_prueba` | No generan notificaciones (E2E y pruebas no ensucian la campana). |
| Cambio de responsable | Las notificaciones ya creadas quedan con quien las recibió; las nuevas van al `owner_admin_id` vigente. |
| Alumno sin `owner_admin_id` | No se crea notificación (hoy no hay ninguno). |
| `datos` | Liviano: identificadores para navegar y lo mínimo para mostrar el renglón. Nada de copiar ejercicios ni series: eso se lee de la sesión. |
| Dónde se crea | En el servidor, al final de `guardarSesionAction`, con `after()`. No con un trigger (ver "Por qué no un trigger"). |
| Leer y marcar como leídas | Con la sesión del admin y la RLS: la carga inicial en el layout (servidor) y lo demás desde el navegador con el cliente de Supabase, sin server actions (decidido al implementar: una server action en vuelo se cruza con la navegación de Next al tocar una notificación, y cada una es una invocación más de Vercel). |
| Campana en mobile | Una pestaña más ("Avisos") en la barra de abajo, que abre la hoja inferior. No un botón fijo arriba a la derecha: ahí ya está el botón de ayuda de Turnos. |

## Base de datos

Migración aditiva `supabase/migrations/<timestamp>_crear_notificaciones.sql`. Se aplica a producción antes del push, como siempre.

### Tabla `public.notificaciones`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid, pk | `gen_random_uuid()` |
| `admin_id` | uuid, not null | FK a `admins(id)`, `on delete cascade`. Destinatario. |
| `alumno_id` | uuid | FK a `alumnos(id)`, `on delete cascade`. Nullable para tipos futuros que no sean de un alumno. |
| `tipo` | text, not null | check: `tipo in ('entrenamiento_completado')` |
| `titulo` | text, not null | Texto ya armado, con el nombre del alumno al momento de crearla. Check 1–200 caracteres. |
| `cuerpo` | text | Preview del comentario, ya recortada. Check ≤ 200 caracteres. |
| `datos` | jsonb, not null, default `'{}'` | Ver abajo. Check `jsonb_typeof(datos) = 'object'`. |
| `leida_at` | timestamptz | `null` = no leída. |
| `created_at` | timestamptz, not null | default `now()` |

`titulo` y `cuerpo` se guardan armados (y no se recalculan al mostrar) para que la notificación diga lo que pasó en ese momento aunque después cambie el nombre del alumno o se edite el texto del registro.

`datos` para `entrenamiento_completado`:

```json
{
  "sesionId": "uuid",
  "diaId": "uuid",
  "numeroSemana": 2,
  "numeroDia": 3,
  "nombreDia": "Tren inferior",
  "duracionSegundos": 3120
}
```

`nombreDia` y `duracionSegundos` pueden ser `null`. `numeroSemana`, `numeroDia`, `nombreDia` y `duracionSegundos` son lo único que se copia: es lo que muestra el renglón ("Semana 2 · Día 3 · Tren inferior · 52 min") sin tener que ir a buscar la sesión por cada notificación.

### Índices

- `(admin_id, created_at desc)`: el listado de la campana.
- `(admin_id) where leida_at is null`: el conteo del badge.
- `((datos->>'sesionId')) where tipo = 'entrenamiento_completado'`: el trigger de limpieza.
- `(alumno_id)`: la FK.

### RLS y permisos

```sql
alter table public.notificaciones enable row level security;

create policy "admin lee sus notificaciones"
  on public.notificaciones for select to authenticated
  using (admin_id = (select auth.uid()));

create policy "admin marca sus notificaciones"
  on public.notificaciones for update to authenticated
  using (admin_id = (select auth.uid()))
  with check (admin_id = (select auth.uid()));

-- Nadie inserta ni borra con su sesión: solo el servidor (service role).
revoke insert, update, delete on public.notificaciones from anon, authenticated;
grant update (leida_at) on public.notificaciones to authenticated;
```

- Las policies son las que usa Realtime para decidir qué eventos le llegan a cada navegador: un admin nunca recibe los INSERT de otro.
- Un alumno no puede fabricar notificaciones: no hay policy ni permiso de INSERT.
- El UPDATE queda limitado a `leida_at` con grant por columna (mismo criterio que `actividades_extra`).
- Las lecturas y marcas van con la sesión del admin, así que la RLS es la que aísla; el filtro explícito por `admin_id` es solo para usar los índices.

### Limpieza cuando se borra la sesión

Trigger `after delete on public.sesiones for each row` que borra las notificaciones `entrenamiento_completado` con `datos->>'sesionId' = old.id::text`. Cubre todos los caminos: el profe reabre el día (`lib/rutina-admin.ts:277`), se borra el día, se borra el alumno, o `guardarSesionAction` deshace la sesión por un error.

Es `security definer` con `search_path` fijo: el borrado puede venir de la sesión del alumno (el rollback de `guardarSesionAction`), que no tiene permisos sobre `notificaciones`. `revoke execute` de `public, anon, authenticated`, como las otras funciones de trigger.

### Realtime

```sql
alter publication supabase_realtime add table public.notificaciones;
```

Es la primera tabla de la publicación (hoy existe pero está vacía).

## Código

### `lib/notificaciones.ts` (puro, con tests)

- Tipos: `TipoNotificacion = "entrenamiento_completado"`, `DatosEntrenamientoCompletado`, `Notificacion` (fila mapeada a camelCase: `id`, `tipo`, `alumnoId`, `titulo`, `cuerpo`, `datos`, `leida`, `createdAt`).
- `textoEntrenamientoCompletado({ nombreAlumno, comentarioGeneral, comentariosEjercicios })` → `{ titulo, cuerpo }`:
  - con algún comentario: `"{nombre} terminó su entrenamiento y te dejó un comentario."`;
  - sin comentarios: `"{nombre} terminó su entrenamiento."` y `cuerpo = null`;
  - `cuerpo`: el general, o `"{ejercicio}: {comentario}"` del primer ejercicio con comentario. Se recorta con `recortarPreview` (140 caracteres, corta en el último espacio y agrega "…"; colapsa saltos de línea en un espacio).
  - Comentarios vacíos o solo espacios no cuentan.
- Registro por tipo: `REGISTRO_NOTIFICACIONES[tipo] = { href(notificacion), detalle(notificacion) }`.
  - `entrenamiento_completado.href` → `/admin/entrenamientos/alumnos/{alumnoId}?dia={diaId}`.
  - `entrenamiento_completado.detalle` → `"Semana 2 · Día 3 · Tren inferior · 52 min"` (omite lo que sea `null`; la duración con `formatearDuracion` existente).
- `mapearFilaNotificacion(fila)`: valida `tipo` contra el registro; una fila de un tipo desconocido se descarta (no rompe la campana si la base va adelantada al código).

### `lib/fecha.ts`

`momentoRelativo(iso, ahora)` para el renglón: "recién", "hace 5 min", "hace 3 h", "ayer 18:40", "lun 18:40" (esta semana), "12/09" (más viejo). En hora de Argentina. Con tests. No existe un helper parecido hoy.

### `lib/notificaciones-datos.ts` (servidor y navegador)

Las dos consultas de la campana, escritas una sola vez. Reciben el cliente (siempre uno con la sesión del admin):

- `consultarNotificaciones(supabase, adminId)` → `{ notificaciones, noLeidas }`: las últimas 20 y el conteo de no leídas.
- `marcarNotificacionesLeidas(supabase, adminId, id?)`: `leida_at = now` en una o en todas las no leídas.

### `lib/notificaciones-server.ts` (`server-only`)

- `crearNotificacion({ adminId, alumnoId, tipo, titulo, cuerpo, datos })`: insert con `supabaseAdmin`. Es la puerta única para todos los tipos.
- `notificarEntrenamientoCompletado({ alumnoId, sesionId, diaId, duracionSegundos, comentarioGeneral, comentariosEjercicios })`:
  1. Lee con `supabaseAdmin` el alumno (`nombre, owner_admin_id, es_prueba`) y el día (`numero_semana, numero_dia, nombre`) en paralelo.
  2. Sale sin hacer nada si `es_prueba`, si no hay `owner_admin_id` o si la sesión ya no existe (el profe la reabrió en el medio; el trigger no la habría encontrado).
  3. Arma título y cuerpo con `textoEntrenamientoCompletado` y llama a `crearNotificacion`.
  4. Cualquier error se loguea (`console.error`) y se traga: nunca sube.
- `obtenerNotificacionesAdmin(adminId)`: la carga inicial del layout, con el cliente de servidor y la sesión del admin. Si falla devuelve la campana vacía.

### Disparo en `guardarSesionAction`

Al final, después del último insert exitoso y antes del `return { ok: true }`:

```ts
after(() =>
  notificarEntrenamientoCompletado({
    alumnoId: user.id,
    sesionId: sesion.id,
    diaId,
    duracionSegundos,
    comentarioGeneral: comentarioSesion,
    comentariosEjercicios, // [{ nombre, comentario }] en orden del plan
  }),
);
```

`comentariosEjercicios` se arma con lo que la acción ya tiene validado: los ejercicios (con el nombre del catálogo) y los resultados de bloques AMRAP/EMOM (con el nombre del bloque) que tienen comentario, en el orden del plan (`bloque.orden`, después `ejercicio.orden`). No hay consultas nuevas en el camino del alumno.

`after()` hace que el alumno reciba la respuesta sin esperar la notificación, y que una falla al notificar nunca convierta un guardado exitoso en error.

### Por qué no un trigger

Un `after insert on sesiones` corre cuando la sesión todavía no tiene ejercicios (se insertan después, uno por uno), así que no vería los comentarios por ejercicio. Y si un insert posterior falla, la acción borra la sesión: el trigger habría notificado un entrenamiento que no quedó guardado. La limpieza sí va en la base (trigger de delete) porque ahí lo importante es que corra venga el borrado de donde venga.

### Carga inicial: `app/admin/layout.tsx`

Con admin logueado, el layout trae `obtenerNotificacionesAdmin(admin.id)` y se lo pasa a `NavegacionAdmin`. Si falla, la campana arranca vacía (no tira el layout).

### Estado: `components/admin/useNotificaciones.ts`

Lo usa `NavegacionAdmin` una sola vez y se lo pasa a las dos campanas (la barra lateral y la de abajo están siempre montadas; una se esconde por CSS), así hay un solo estado y una sola suscripción de Realtime.

### Link directo al entrenamiento

`/admin/entrenamientos/alumnos/[id]/page.tsx` lee `searchParams.dia` (con `obtenerPeriodoDelDia` de `lib/rutina-admin.ts`):

- Si el día es del período vigente: `AlumnoDetalle` arranca con ese día seleccionado (nueva prop `diaInicialId`), en modo control.
- Si es de un período archivado (`entrenamiento_dias.periodo_archivado_id`): arranca mirando ese período (nueva prop `periodoInicialId`) con ese día seleccionado.
- Si el día ya no existe o es de otro alumno: se ignora y abre como hoy.

El día se busca con `supabaseAdmin` filtrando por `alumno_id = id` del path.

### Campana: `components/admin/CampanaNotificaciones.tsx`

Componentes cliente `CampanaLateral` y `CampanaMovil`. Reciben el estado y las acciones de `useNotificaciones`.

**Dónde va**

- **Escritorio:** en la barra lateral, a la derecha del logo "Panel". En modo compacto, debajo del logo. Abre un panel flotante (≈360 px de ancho, máx. 70vh con scroll) que sale hacia la derecha de la barra. Cierra con Escape, clic afuera o al navegar.
- **Mobile:** una pestaña "Avisos" en la barra fija de abajo (pasa de 5 a 6 columnas), con el mismo badge. Abre la `HojaInferior` existente con el mismo listado.

**Badge**

Número de no leídas sobre la campana; "9+" desde 10; sin badge en 0. `aria-label` "Notificaciones, 3 sin leer".

**Renglón**

- No leída: punto azul a la izquierda, fondo `bg-blue/10`, título en `text-ink` bold.
- Leída: sin punto, fondo transparente, título en `text-muted`.
- Debajo del título: la preview en itálica entre comillas (si hay), una línea con `detalle` del registro y `momentoRelativo`.
- Botón chico "Marcar como leída" (ícono de check) solo en las no leídas.
- Tocar el renglón: lo marca como leída (optimista) y navega al `href` del registro. Cierra el panel.

**Encabezado del panel:** "Notificaciones" y el botón "Marcar todas como leídas" (deshabilitado si no hay no leídas).

**Vacío:** "Todavía no hay notificaciones. Cuando un alumno termine un entrenamiento, te aparece acá."

**Estado y sincronización**

- Arranca con lo que trajo el layout.
- Marcar leída/todas: actualiza el estado local al toque y escribe con el cliente del navegador; si falla, vuelve a pedir el estado real.
- Realtime: con `createClient()` de `lib/supabase/client.ts` (toma la sesión del admin de las cookies), se suscribe a `postgres_changes` `INSERT` en `notificaciones` con `filter: admin_id=eq.{adminId}`. Cada evento se mapea con `mapearFilaNotificacion`, se agrega arriba (sin duplicar por `id`), se recorta a 20 y suma al badge. Al desmontar, `removeChannel`.
- Al volver la pestaña al frente (`visibilitychange`), si pasaron más de 30 segundos desde la última sincronización, y siempre que Realtime se reconecta, vuelve a pedir la campana y reemplaza el estado: cubre eventos perdidos con la conexión cortada y lecturas hechas en otra pestaña. Una respuesta pedida antes de un cambio local (marcar, o una nueva por Realtime) se descarta por vieja.
- Si `createClient()` devuelve `null` (Supabase sin configurar), la campana se queda con lo que trajo el layout.

Se actualiza el comentario de `lib/supabase/client.ts`, que hoy dice que solo lo usa el flujo de "olvidé mi contraseña".

## Errores

| Caso | Qué pasa |
|---|---|
| Falla crear la notificación | El alumno no se entera; se loguea. El entrenamiento queda guardado igual. |
| Alumno `es_prueba` o sin dueño | No se crea nada. |
| El profe reabre el día | El trigger borra la notificación; si estaba abierta en la campana, desaparece en la próxima sincronización. |
| Falla marcar como leída | Se vuelve a pedir el estado real de la base. |
| Se corta Realtime | Las nuevas aparecen al volver a la pestaña o al recargar. |
| Link a un día que ya no existe | Abre el detalle del alumno como hoy. |

## Tests

- `lib/notificaciones.test.ts`: título con y sin comentarios; preview del general; preview de ejercicio con prefijo; comentarios solo con espacios no cuentan; recorte en espacio con "…"; `detalle` omitiendo nulos; `href`; tipo desconocido se descarta en `mapearFilaNotificacion`.
- `lib/notificaciones.test.ts` también cubre el estado de la campana: agregar (sin duplicar, con tope), marcar una y marcar todas.
- `lib/momento-relativo.test.ts`: `momentoRelativo` en cada tramo, cruzando medianoche en hora de Argentina.
- Prueba a mano (la base local es la de producción):
  - con una cuenta **no** `es_prueba` y su dueño logueado en otra ventana: completar un día con y sin comentarios, ver que aparece sin recargar, tocarla y caer en el día;
  - con un segundo admin logueado: no le llega;
  - reabrir el día desde el admin: la notificación desaparece;
  - "Alumno de Prueba" completa un día: no se crea nada;
  - mobile (hoja inferior) y escritorio (panel flotante, nav compacta).
  - Al terminar, borrar las sesiones y notificaciones de prueba creadas.

## Entrega

- Rama nueva desde `origin/main`.
- Migración aplicada a producción antes del push.
- `VERSION_APP` sube a 2.14.

## Cambio del mismo día: botón verde y página de Comentarios

Pedido del usuario después de ver la campana: un botón verde fijo, como el de WhatsApp, que abra un modal con lo **sin leer**, y una página para ver todo lo ya leído. Reemplaza a la campana de la barra lateral y a la pestaña "Avisos" de mobile (la barra de abajo vuelve a 5 columnas): dos entradas para lo mismo sobraban.

- **Botón (`components/admin/BotonNotificaciones.tsx`):** fijo abajo a la derecha en todo el panel (en mobile, arriba de la barra de navegación), verde `#25d366` con el ícono oscuro como el botón de WhatsApp de Turnos, y el número de no leídas en crimson. Abre `HojaInferior` (modal centrado en escritorio, hoja desde abajo en mobile) con las no leídas, "Marcar todas como leídas" y un link a la página.
- **El estado ahora son solo las no leídas** (hasta 50, `LIMITE_SIN_LEER`) más el total: marcar una la saca de la lista. `consultarNoLeidas` lo trae en una sola consulta (`count: "exact"` con `limit`).
- **Página `/admin/comentarios`** (nav, grupo Gestión): el historial (hasta 200, `LIMITE_HISTORIAL`) con dos filtros, "Con comentario" (por defecto) y "Todos los entrenamientos". Se le suman arriba las que llegan por Realtime mientras está abierta.
- **Un solo estado para todo el panel:** `ProveedorNotificaciones` (contexto) en el layout, alrededor de la navegación, el contenido y el botón. La página marca como leídas por ese mismo estado, así el número del botón baja también. Después de marcar una se vuelve a pedir el total, por si era una no leída que no entraba en la lista.
