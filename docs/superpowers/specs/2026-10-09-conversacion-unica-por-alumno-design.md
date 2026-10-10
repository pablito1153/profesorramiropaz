# Conversación única por alumno — diseño

Fecha: 2026-10-09. Reemplaza el modelo "una conversación por día" de
`2026-10-05-conversacion-con-el-profe-design.md` y extiende
`2026-10-07-comunicacion-profe-alumno-design.md` (hilos por ejercicio, peso
sugerido, videos), que se conservan.

## Objetivo

Cada alumno tiene **una sola conversación permanente** con su profe
responsable, como WhatsApp: todos los mensajes en orden cronológico, sin
vencimiento, a través de los períodos. Los comentarios que el alumno deja al
terminar un entrenamiento (generales y por ejercicio/bloque) **aparecen en esa
conversación sin duplicar su texto**, con su contexto. El profe la atiende
desde una bandeja por alumno; el alumno la abre desde un botón de sobre.

En la interfaz se sigue llamando "Conversación con el profe" (nunca "chat").

## Decisiones tomadas con el usuario

1. **Videos:** el archivo vive 15 días en Storage y después se borra; el
   mensaje queda con "Video no disponible".
2. **Quién escribe:** un alumno `activo` puede mandar mensajes directos aunque
   su período haya vencido. Un mensaje anclado a un ejercicio/bloque/día sigue
   exigiendo un día de su período vigente (regla actual).
3. **Bandeja:** página nueva `/admin/conversaciones`; `/admin/comentarios`
   queda como historial de entrenamientos.
4. **Historial:** los comentarios previos (29 generales + 91 por ejercicio al
   2026-10-09) entran a la conversación como ya leídos, con su contexto.
5. **Reabrir un día** no borra el rastro de sus comentarios: quedan archivados
   en la conversación, plegados y marcados como de un entrenamiento reabierto.
6. **Fechas:** los comentarios históricos (importados) llevan la fecha real
   de su fila de origen (`sesion_ejercicios.created_at`,
   `sesion_bloques.created_at`, `sesiones.created_at`), se muestran solo con
   la fecha y el rótulo "Al finalizar el entrenamiento", nunca con una hora
   de escritura inventada. Los nuevos llevan la hora real del guardado según
   la base (`now()`), no la `created_at` que pueda mandar el cliente por la
   API; la reconciliación tampoco acepta fechas futuras. (Ajustado el
   2026-10-10 a pedido del usuario.)
7. **Guardar un entrenamiento nunca falla por la conversación** (ver
   "Comentarios: sincronización").
8. **Transición de PWA:** los clientes viejos siguen pudiendo enviar y marcar
   leído sin duplicar ni perder nada (ver "Transición").
9. **Responder a un mensaje** (cita, como WhatsApp): los dos lados.
10. Dock móvil: botón de sobre redondo a la izquierda del dock (gemelo del
    botón de menú); en desktop, ítem de la barra lateral. Ambos abren el mismo
    modal.

## Estado actual (resumen de la inspección)

- `conversaciones`: una fila por `dia_id` (UNIQUE), con `ultimo_*_at` y
  `leida_*_at`. RLS esconde lo de más de 15 días; `pg_cron`
  (`limpiar-conversaciones-vencidas`) lo borra.
- `conversacion_mensajes`: `alumno_id`, `dia_id` (cascade), autor, texto,
  anclas `rutina_ejercicio_id`/`rutina_bloque_id` (set null),
  `ejercicio_id_ancla` (trigger), `peso_sugerido`, `video_path`. Publicada en
  Realtime, filtrada por `alumno_id`.
- Comentarios: `sesiones.comentario` (≤ 2000), `sesion_ejercicios.comentario`
  y `sesion_bloques.comentario` (≤ 1000). `crear_mensajes_de_sesion` copia los
  de ejercicio/bloque al hilo (hoy hay 2 copias en producción).
- Escritura solo por RPC `security definer` con `auth.uid()` y `p_como`
  (una cuenta puede ser alumno y admin). Lectura: alumno lo suyo; admin solo
  si es el responsable actual (`es_responsable_de`). No hay lectura compartida
  entre admins y se conserva así.
- Datos al 2026-10-09: 18 conversaciones de 13 alumnos (máx. 3 por alumno),
  33 mensajes, 0 videos, 0 pesos, 0 notificaciones `mensaje_alumno` pendientes.
- `reabrirDia` (clave de servicio) borra la sesión; `eliminarDia` borra el día
  en cascada (sesión y conversación del día); `guardarSesionAction` borra la
  sesión con la sesión del alumno si falla a mitad del guardado.
- `public/sw.js` nunca cachea navegaciones: un cliente viejo es solo una
  pestaña/PWA que quedó abierta durante el deploy.

## Modelo de datos

### `conversaciones` (se conserva la tabla)

- Pasa a ser **una por alumno**: `unique (alumno_id)`.
- `dia_id` queda **nullable y en null**, con FK `on delete set null`, sin
  UNIQUE. Se mantiene solo para que los clientes viejos no fallen al
  seleccionarla; se elimina en una migración de limpieza posterior.
- Sin vencimiento: policies sin el filtro de 15 días; se desprograma el job de
  `pg_cron`.
- Se agrega a la publicación `supabase_realtime` (para el "visto" en vivo y la
  bandeja).

### `conversacion_mensajes` (se conserva la tabla)

Columnas nuevas:

| Columna | Tipo | Para qué |
|---|---|---|
| `origen` | text not null default `'mensaje'`, check in (`mensaje`, `comentario_general`, `comentario_ejercicio`, `comentario_bloque`) | Distinguir mensaje directo de comentario |
| `sesion_id` | uuid → `sesiones` on delete set null | Fuente de un comentario general |
| `sesion_ejercicio_id` | uuid → `sesion_ejercicios` on delete set null | Fuente de un comentario de ejercicio |
| `sesion_bloque_id` | uuid → `sesion_bloques` on delete set null | Fuente de un comentario de bloque |
| `archivado_at` | timestamptz | La fuente se borró (día reabierto/eliminado): el texto quedó congelado acá |
| `importado` | boolean not null default false | Vino del backfill: fecha sin hora, no cuenta como no leído |
| `responde_a_id` | uuid → `conversacion_mensajes` on delete set null | Cita ("Responder") |

Cambios:

- `dia_id` nullable, FK `on delete set null` (borrar un día no borra la
  conversación). Un mensaje directo sin contexto no tiene día.
- `texto` nullable. Regla (CHECK):
  - `origen = 'mensaje'`: sin FKs de sesión, sin `archivado_at`, texto ≤ 1000
    y con contenido (texto, peso o video), como hoy.
  - comentario: `autor = 'alumno'`, sin peso ni video, solo la FK de su
    origen, y **o bien** sin texto propio (`archivado_at is null and texto is
    null`: se lee de la fuente), **o bien** archivado con el texto congelado
    (`archivado_at is not null and texto` entre 1 y 2000). El CHECK no exige
    que la FK siga puesta: si un archivado fallara, el `set null` de la FK no
    puede trabar el borrado de la sesión; ese renglón se muestra como
    "Comentario no disponible".
- Índices únicos parciales en `sesion_id`, `sesion_ejercicio_id` y
  `sesion_bloque_id` (`where … is not null`): **un comentario no puede tener
  dos renglones**, ni por la migración, ni por un reintento, ni por un
  cliente viejo.
- Índice `(conversacion_id, created_at desc, id desc)` para paginar; índice en
  `responde_a_id`.

El texto de un comentario vigente **vive solo en su tabla de origen**. Si se
edita, la conversación muestra el texto nuevo; si se borra, ver "Archivar".

## Comentarios: sincronización

Triggers `after insert or update of comentario` en `sesiones`,
`sesion_ejercicios` y `sesion_bloques`, y `before delete` en las tres:

- **Insert con comentario no vacío:** crea la conversación si no existe
  (`insert … on conflict (alumno_id) do nothing`) y el renglón puntero con
  `dia_id`, el ancla de rutina (solo si sigue siendo de ese día) y
  `created_at = new.created_at`. Actualiza `ultimo_mensaje_at` y
  `ultimo_del_alumno_at`; **no** toca `leida_alumno_at` (terminar un
  entrenamiento no es haber leído lo que escribió el profe, a diferencia de
  `crear_mensajes_de_sesion`, que lo marcaba). **No notifica**: ya avisa
  "terminó su entrenamiento".
- **Update:** de vacío a texto → crea el puntero; de texto a vacío → mismo
  tratamiento que un borrado; de texto a otro texto → nada (se lee de la
  fuente).
- **Delete / vaciado — archivar o retirar:**
  - Si lo hace **el propio alumno** (`auth.uid() = alumno_id`: hoy solo pasa
    cuando `guardarSesionAction` deshace un guardado a medias), el puntero se
    **borra**: ese comentario nunca llegó a enviarse.
  - En cualquier otro caso (clave de servicio: "reabrir día", "eliminar día")
    se **archiva**: `texto` = el comentario, `archivado_at = now()`; la FK pasa
    a null sola. Conserva la trazabilidad y las respuestas que lo citan.
  - Si el alumno ya no existe (borrado en cascada) no hace nada.
- **Nunca rompe el guardado:** el cuerpo de cada trigger va en un bloque
  `begin … exception when others then raise warning … end`. Si falla, el
  comentario queda en su tabla y lo recupera la reconciliación.
- **Reconciliación** `conversacion_reconciliar_comentarios(p_importado
  boolean)`: idempotente (gracias a los únicos), crea los punteros que falten.
  La usa la migración (backfill, `p_importado = true`) y la corre todos los
  días el cron existente `/api/cron/vencimiento-cuota` con la clave de
  servicio (`p_importado = false`).
- `crear_mensajes_de_sesion` pasa a ser un no-op que devuelve 0 (un servidor
  viejo entre la migración y el deploy no puede volver a copiar), y se saca su
  llamada de `guardarSesionAction`.
- El límite de 15 s y la cuota de videos cuentan solo `origen = 'mensaje'`.

## Funciones (RPC)

Todas `security definer`, `set search_path = ''`, con `auth.uid()` y `p_como`.

- `conversacion_verificar(p_alumno_id, p_como) returns alumnos` (interna):
  alumno → `p_alumno_id = auth.uid()`; profe → `owner_admin_id = auth.uid()`.
- `conversacion_enviar(p_id, p_alumno_id, p_como, p_texto, p_dia_id,
  p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path,
  p_responde_a_id)`:
  - `p_id` lo genera el cliente: si ya existe en esa conversación y del mismo
    autor, devuelve ese mensaje (reintento idempotente); si existe en otra,
    error.
  - Alumno: `activo`. Con día o ancla, el día tiene que ser suyo y de su
    período vigente (`fuera_de_periodo`). Profe: responsable actual; con día,
    cualquier día del alumno.
  - Anclas del día (`ancla_invalida`), peso solo del profe sobre un ejercicio,
    video solo del alumno sobre un ejercicio/bloque, ritmo de 15 s, cuota de 3
    videos: como hoy.
  - `p_responde_a_id` tiene que ser de la misma conversación.
  - Notificación `mensaje_alumno`: una pendiente **por alumno**; título "X te
    escribió." o "X te escribió sobre Press de banca."; `datos` con
    `conversacionId`, `diaId` (o null) y los números del día si hay.
  - Devuelve el mensaje ya armado como lo devuelve `conversacion_listar`.
- `conversacion_listar(p_alumno_id, p_como, p_antes_at, p_antes_id,
  p_despues_at, p_limite default 40, p_dia_id default null)`:
  - Sin cursores: las últimas `p_limite`. Con `p_antes_*`: página anterior.
    Con `p_despues_at`: lo posterior (lo que llegó por Realtime). Con
    `p_dia_id`: todo lo de ese día (para los renglones por ejercicio).
  - Resuelve el texto (fuente o congelado), el nombre del ancla (ejercicio del
    catálogo o bloque), "Semana N · Día M" del día, si el video sigue
    disponible (`created_at > now() − 15 días`) y el extracto/autor del
    mensaje citado.
  - Hace falta como función porque el profe no puede leer `sesion_*` con su
    sesión.
- `conversacion_marcar_leida(p_alumno_id, p_como)`: como hoy pero por alumno;
  del lado del profe también marca leídas sus notificaciones `mensaje_alumno`
  de ese alumno.
- `conversaciones_bandeja(p_limite default 30, p_antes_at)`: solo las del
  admin que llama, por `ultimo_mensaje_at desc`; nombre, último mensaje con
  texto resuelto y origen, cantidad sin leer (mensajes y comentarios del
  alumno posteriores a `leida_profe_at`, sin contar los importados). Una sola
  consulta con `lateral`: sin N+1.

**Compatibilidad (se borran en la migración de limpieza):**
`enviar_mensaje_conversacion(p_dia_id, …)` y
`marcar_conversacion_leida(p_dia_id, p_como)` quedan como envoltorios que
resuelven el alumno del día y llaman a las nuevas, con la misma firma y el
mismo tipo de retorno.

## Seguridad

- Tablas: `select` para `authenticated` vía RLS (alumno: su conversación;
  responsable actual: las de sus alumnos), sin `insert/update/delete`.
- Escritura solo por las funciones de arriba. El autor sale de `p_como`
  verificado contra `auth.uid()`: un alumno no puede escribir como profe ni
  sobre otro alumno; `autor_admin_id` lo pone la base.
- Realtime respeta la RLS. Los punteros no llevan texto en el payload.
- Storage de videos: sin cambios en las policies; la limpieza borra además los
  archivos de mensajes con más de 15 días (`videos_conversacion_huerfanos`).

## Migración de datos

Un solo archivo `supabase/migrations/20261009120000_conversacion_unica_por_alumno.sql`,
transaccional, con `if not exists`/bloques `do` para poder correrla dos veces:

1. Guarda los conteos de partida (mensajes, comentarios no vacíos).
2. Columnas e índices nuevos; `dia_id`/`texto` nullable; FKs nuevas.
3. **Unificación por alumno:** queda la conversación más vieja.
   - `ultimo_*_at` = máximo de las del alumno.
   - Lectura conservadora, por lado: si en alguna conversación había algo del
     otro lado sin leer, `leida_*_at` = un microsegundo antes del primero de
     esos mensajes; si no, el máximo de las lecturas. Ningún mensaje sin leer
     pasa a leído; como contrapartida, algún mensaje ya leído de otro día
     puede quedar después del separador "sin leer" (una sola marca de
     lectura no puede representar las dos cosas). Al 2026-10-09 hay 6
     conversaciones sin leer del lado del alumno y 4 del lado del profe.
   - Los mensajes se mueven a la que queda; las notificaciones
     `mensaje_alumno` se re-apuntan (`datos.conversacionId`) **antes** de borrar
     las cabeceras vacías (si no, el trigger existente las borraría). Recién
     ahí se borran las cabeceras vacías.
4. Las copias de comentarios existentes (`origen='mensaje'`, alumno, anclado,
   texto idéntico al comentario de la sesión de ese día, creado hasta 10 min
   después de la sesión) pasan a punteros (`origen`, FK, `texto = null`,
   `created_at` = el de la fila de origen). No se borra ningún mensaje.
5. Backfill: `conversacion_reconciliar_comentarios(true)` (incluye períodos
   archivados). Después, por conversación: `ultimo_*_at` con el máximo; y si
   no había nada sin leer del alumno, `leida_profe_at` sube hasta el último
   importado (entran ya leídos).
6. `conversaciones.dia_id` en null; constraints nuevas; policies; Realtime;
   `cron.unschedule`.
7. Verificaciones que abortan la migración si fallan: mensajes = previos (no
   se perdió ni duplicó ninguno); como mucho una conversación por alumno;
   cada comentario no vacío tiene exactamente un puntero; ningún mensaje
   apunta a una conversación de otro alumno.

Alumnos eliminados: ya se fueron en cascada (como sus sesiones). Días
eliminados antes de hoy: sus conversaciones ya no existen; nada que recuperar.

## Transición (PWA y deploy)

Orden: **migración primero** (compatible con el código viejo), **push
después**. Durante la ventana y para pestañas que quedaron abiertas:

| Cliente/servidor viejo hace | Resultado |
|---|---|
| `enviar_mensaje_conversacion(dia, …)` | Envoltorio → un mensaje en la conversación única, con su día. Ritmo de 15 s intacto. |
| `marcar_conversacion_leida(dia, …)` | Envoltorio → marca la conversación del alumno. |
| `select … from conversaciones where dia_id = X` | Sin filas (no error): ve el hilo vacío hasta recargar; nada se perdió. |
| Servidor viejo llama `crear_mensajes_de_sesion` | No-op: los triggers ya crearon los punteros; no hay copia duplicada. |
| Realtime viejo recibe un puntero sin texto | Burbuja vacía transitoria en la vista vieja; al recargar se ve bien. |

El cliente nuevo manda `p_id` propio: un reintento por red inestable no
duplica. Una migración de limpieza posterior (no en esta tanda) borra los
envoltorios y `conversaciones.dia_id`.

## Interfaz

### Componente compartido `Chat` (`components/conversacion/Chat.tsx`)

- Burbujas: propias a la derecha (`bg-blue/20`), del otro lado a la izquierda
  (`bg-surface-high`), como hoy. Autor: "Vos" / "El profe" / nombre del
  alumno.
- Separadores de fecha: "Hoy", "Ayer", "lun 5 de oct." (zona de Argentina).
- Separador "Mensajes sin leer" al abrir, si corresponde.
- Etiqueta de origen, chica, arriba de la burbuja: "Press de banca · Sem 2 ·
  Día 1", "Entrenamiento del día · Sem 2 · Día 1", o "Sobre Press de banca"
  para un mensaje directo anclado. Comentarios con el borde punteado de hoy.
- Comentario archivado: plegado, apagado, "Comentario de un entrenamiento
  reabierto"; se despliega al tocarlo.
- Cita: bloque chico con autor y extracto del mensaje citado (o "Mensaje no
  disponible"); al tocarla, salta a ese mensaje si está cargado.
- "Responder": botón chico al tocar/pasar sobre una burbuja; el compositor
  muestra la cita con ✕.
- "Visto": en los mensajes propios, ✓ enviado / ✓✓ visto (`leida_*_at` del
  otro lado), en vivo.
- Envío optimista con id propio: "Enviando…", y si falla "No se envió ·
  Reintentar" (mismo id, sin duplicar).
- Carga: últimas 40; las anteriores al llegar arriba (IntersectionObserver),
  manteniendo la posición. Baja sola solo si estabas cerca del final; si no,
  píldora "Mensajes nuevos ↓".
- Video: el de hoy (`VideoMensaje`); vencido → "Video no disponible".
- Sin librerías nuevas; textarea que crece hasta 5 renglones; respeta
  `safe-area` y el teclado del celular (`100dvh`).

### Alumno

- `ProveedorConversacionAlumno` (reemplaza a `ProveedorConversacionesAlumno`)
  en los layouts de `/entrenamientos` y `/nutricion`: **un solo canal** de
  Realtime por alumno (INSERT de mensajes + UPDATE de su conversación), estado
  "hay algo sin leer", abrir el modal (con o sin ancla). `ProveedorMensajesDia`
  y la tarjeta del Inicio dejan de abrir canales propios.
- Botón de sobre (`Mail`) a la izquierda del dock móvil, píldora redonda del
  mismo vidrio que el menú, con puntito si hay algo sin leer. En desktop,
  ítem "Conversación con el profe" en la barra lateral con el mismo puntito.
- `ModalConversacion`: pantalla completa en mobile, diálogo en desktop.
- Pantalla del día: sale `ConversacionDelDia`. Quedan el renglón "Rami: …",
  el puntito por ejercicio, el peso sugerido y "Antes de empezar". "Responder"
  de un ejercicio abre el modal con "Sobre: Press de banca ✕" (y adjuntar
  video, como hoy).
- Inicio: una tarjeta "El profe te respondió" que lleva a
  `/entrenamientos?conversacion=1` (abre el modal).
- Sale el puntito de "Entrenamiento" del dock y de los días: pasa al sobre.

### Profe

- `/admin/conversaciones` (nuevo ítem "Conversaciones" en `NavegacionAdmin`):
  - Lista: nombre, extracto con su etiqueta de origen, hora relativa, contador
    de sin leer; por actividad; en vivo (un canal sobre `conversaciones`, la
    RLS deja pasar solo las suyas; refresco agrupado).
  - Desktop: lista | conversación en dos columnas. Mobile: lista → conversación
    (`?alumno=<id>`), con volver.
  - Respuestas frecuentes en el compositor del profe (como `RespuestaInline`).
- Detalle del alumno (`ControlDia`): el hilo del día se reemplaza por "Abrir
  conversación con {alumno}" → `/admin/conversaciones?alumno=<id>`.
  `RespuestaPorEjercicio` queda (mensaje anclado con peso sugerido).
- Notificación `mensaje_alumno` → `/admin/conversaciones?alumno=<id>`.
- `/admin/comentarios`: igual, con "Sin responder" calculado sobre la
  conversación del alumno (hay mensaje del profe posterior al comentario o al
  mensaje), sin el corte de 15 días. "Responder" desde un renglón manda a la
  conversación del alumno con el día como contexto.
- Admin que no es el responsable: "La conversación es entre {alumno} y su
  responsable", como hoy.

## Rendimiento

- Bandeja: una consulta (`lateral` con el índice de paginación) + conteo de no
  leídos acotado por `leida_profe_at`.
- Historial: páginas de 40 por cursor `(created_at, id)`; nunca se carga todo.
- Realtime: un canal por alumno abierto (alumno) y uno para la bandeja (profe).
  Al llegar un INSERT se pide "lo posterior" por RPC, lo que además corrige
  eventos perdidos; al volver a la pestaña se pide lo posterior y el estado.
- Sugerencias de peso: misma consulta indexada de hoy (sin el filtro de
  vigencia, invalidadas por sesiones posteriores como siempre).

## Riesgos

- **Cambio no aditivo:** lo cubren los envoltorios, el no-op y que el
  `select` viejo devuelve vacío en vez de error.
- **Base compartida con producción:** todo se prueba en seco
  (`begin … rollback`) antes de aplicar, y no se aplica sin autorización.
- **Triggers en tablas de sesión:** blindados con `exception` + reconciliación
  diaria; cubiertos por pruebas que fuerzan una falla.
- **Cascadas al borrar un alumno:** el trigger de archivado no hace nada si el
  alumno ya no existe; probado con un borrado real dentro del rollback.
- **Realtime no filtra los DELETE:** un comentario retirado o archivado se
  refleja al reabrir el modal o al volver a la pestaña, no en vivo.
- **Cuenta alumno+admin:** sigue resuelta con `p_como`.

## Pruebas

- **Vitest** (lógica pura): agrupado por fecha y separadores; unión de páginas
  sin duplicados y en orden; etiquetas de origen; archivado; "visto";
  "Sin responder" por alumno; mapeo de filas de `conversacion_listar` y de
  la bandeja; parser de notificaciones con `diaId` null.
- **SQL** (`supabase/tests/conversacion_unica.sql`, en `begin … rollback`
  sobre la base real, con datos propios del test):
  - unicidad por alumno; migración (conteos, segunda corrida sin cambios,
    copias convertidas, lecturas conservadoras);
  - guardar un entrenamiento con y sin comentarios, comentarios de 2000
    caracteres, bloques, alumno sin conversación previa; **falla forzada del
    trigger sin que falle el insert de la sesión**; reconciliación posterior;
  - deshacer un guardado a medias (como el alumno) retira; reabrir y eliminar
    día (clave de servicio) archiva; borrar un alumno no rompe;
  - orden cronológico y paginación por cursor; responder (misma conversación
    sí, otra no); estados de lectura; idempotencia por `p_id`;
  - RLS impersonando alumno, responsable, otro admin y `anon`; alumno con
    `p_como='profe'`; alumno sobre otro alumno;
  - renovación de período: archivar los días y seguir escribiendo; anclado a
    un día archivado → `fuera_de_periodo`; alumno inactivo → rechazado;
  - envoltorios viejos: un envío y una lectura con la firma vieja.
- **Agregadas el 2026-10-10:** fechas manipuladas desde la API, eliminar un
  día (cascada), permisos de las funciones internas (authenticated y anon),
  reasignación de un alumno (el profe anterior pierde bandeja, mensajes,
  RPC y avisos; el nuevo los recibe) y un escenario armado con valores
  exactos para la parte de datos de la migración.
- **Después de autorizada la migración:** también en el navegador: cortar la
  red y volver (los mensajes perdidos aparecen solos) y reasignar el alumno
  con la bandeja abierta (sale de la lista; la conversación abierta muestra el
  aviso). Playwright con "Alumno de Prueba" y
  "Admin de prueba (Claude)": mensaje en vivo y la bandeja que sube, comentario
  de ejercicio al terminar, cita, visto, paginación, botón de sobre en 390 px
  y desktop, y una pestaña con el código viejo durante la transición.
- `npm run lint`, `tsc`, `npm test`, `npm run build`.

## Fuera de alcance

- Borrar los envoltorios y `conversaciones.dia_id` (migración de limpieza
  posterior, con aviso).
- Notificaciones push fuera de la app.
- Lectura compartida entre admins.
- Versión: 2.27.
