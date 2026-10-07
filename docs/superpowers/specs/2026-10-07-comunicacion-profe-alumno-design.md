# Comunicación profe–alumno: hilos por ejercicio, fichas, videos y herramientas del profe

Fecha: 2026-10-07. Extiende [Conversación con el profe](2026-10-05-conversacion-con-el-profe-design.md) y [Notificaciones del admin](2026-10-05-notificaciones-admin-design.md).

## Objetivo

Que lo que el alumno cuenta de un ejercicio y lo que el profe le contesta vivan en el mismo lugar, que el profe pueda atender muchos alumnos rápido y que ninguna de las dos partes tenga que acordarse de nada. Además, cuatro pedidos del profe que salieron en la misma charla (ejercicios recientes, mensaje previo por día, nota en los fijados, videos de técnica del alumno).

**Éxito:** el alumno comenta un ejercicio y el profe le contesta ahí mismo con un peso sugerido; la próxima vez que el alumno hace ese ejercicio lo ve. El profe filtra "sin responder", ve arriba a quien reportó dolor y contesta con una frase suya sin salir de la notificación.

## Decisiones del usuario

| Tema | Decisión |
|---|---|
| Hilo | Sigue siendo **uno por día**. Los mensajes pueden estar **anclados** a un ejercicio o bloque (AMRAP/EMOM) de ese día, o a ninguno. |
| Comentarios al terminar | El comentario de cada ejercicio se sigue guardando en `sesion_ejercicios.comentario` (historial permanente) y además nace como primer mensaje anclado del hilo. |
| Peso sugerido | Campo opcional que pone solo el profe, en un mensaje anclado a un ejercicio. Es una referencia: el alumno carga lo que quiera. |
| Avisos al alumno | Solo dentro de la app (tarjeta en Inicio + puntito por ejercicio). **Sin push ni mail** en esta tanda. |
| Respuestas frecuentes | Editables y propias de cada admin. |
| Fuera de alcance | Notas permanentes de ejercicio (las que no vencen) y push. Los videos que sube el **alumno** sí entran. |

## Parte A. Hilos anclados a un ejercicio

Migración aditiva sobre `conversacion_mensajes`:

| Columna | Tipo | Notas |
|---|---|---|
| `rutina_ejercicio_id` | uuid null | FK `rutina_ejercicios(id)` **on delete set null**: si el profe saca el ejercicio, el mensaje queda como del día. |
| `rutina_bloque_id` | uuid null | FK `rutina_bloques(id)` on delete set null. |
| `peso_sugerido` | numeric(6,2) null | `check > 0`. |
| `video_path` | text null | Ver parte E. |

`check`: no pueden venir `rutina_ejercicio_id` y `rutina_bloque_id` a la vez; `peso_sugerido` solo con `autor = 'profe'` y `rutina_ejercicio_id` no nulo en el momento de escribirlo (la integridad posterior, tras un `set null`, no se vuelve a validar). El texto pasa a poder ser vacío **solo** si hay ficha, peso o video; el `check` de largo se ajusta.

`enviar_mensaje_conversacion` gana parámetros opcionales (`p_rutina_ejercicio_id`, `p_rutina_bloque_id`, `p_peso_sugerido`, `p_video_path`) y verifica que el ancla pertenezca al día. Se mantiene la regla de acceso y el límite de 15 s para el alumno.

**Comentarios al terminar la sesión.** `guardarSesionAction` ya arma los comentarios por ejercicio. Después del guardado (en el mismo `after()` que notifica) crea un mensaje anclado por cada ejercicio o bloque con comentario. Estos mensajes iniciales **no** generan la notificación `mensaje_alumno` (ya la cubre "terminó su entrenamiento"); se insertan con una función SQL aparte, `crear_mensajes_de_sesion`, `security definer`, que no notifica. Si la conversación ya está vencida se descarta y se empieza de cero, igual que hoy.

**UI alumno.** En la pantalla del día, bajo cada ejercicio con mensajes: un renglón "Rami: …" con el último mensaje del profe anclado a ese ejercicio y un botón "Responder" que abre el hilo del día filtrado por ese ejercicio. En registrar entrenamiento, el ejercicio muestra "Rami sugiere 42,5 kg · tu último fue 40" si hay un `peso_sugerido` vigente. Vigente = del último mensaje del profe con peso para ese **ejercicio del catálogo** (`ejercicio_id_ancla`, fijado al escribir por un trigger, así sobrevive al `set null` del ancla), en cualquier día o semana del alumno, mientras el hilo no venza y no exista una sesión posterior a ese mensaje que ya haya registrado ese ejercicio. El alumno trae las sugerencias de todas sus conversaciones vigentes.

**UI profe.** `ControlDia` muestra, por ejercicio, los mensajes anclados y un campo para responder con el peso sugerido opcional. El hilo general del día sigue igual.

## Parte B. Fichas rápidas

`sesion_ejercicios.ficha` y `sesion_bloques.ficha`, text null con `check` en (`dolor`, `muy_pesado`, `muy_liviano`, `no_termine`). El formulario de registrar entrenamiento agrega cuatro fichas tocables bajo el comentario de cada ejercicio (una a la vez, tocar de nuevo la quita). Es dato de la sesión, permanente.

La notificación `entrenamiento_completado` guarda en `datos` la lista `fichas: [{nombre, ficha}]` y un `hayDolor: boolean`. En la bandeja del profe (campana y `/admin/comentarios`), las notificaciones con `hayDolor` salen primero y con un distintivo. Copy en el lenguaje de las recetas: "Reportó una molestia en: Sentadilla búlgara" (nada prescriptivo sobre el cuerpo, ver feedback de tono).

## Parte C. Herramientas del profe

1. **Responder desde la notificación.** El renglón de la campana y de `/admin/comentarios` abre un cuadro de respuesta ahí mismo (misma `enviarMensajeAction` del lado profe, anclada si la notificación lo está). "Ir al día" sigue disponible.
2. **Respuestas frecuentes.** Tabla `respuestas_frecuentes (id, admin_id, texto, orden, created_at)`, `texto` ≤ 300. RLS: cada admin solo ve y edita las suyas. Pantalla de edición en `/admin/respuestas` (alta, edición, borrado, orden) enlazada desde Comentarios. En los cuadros de respuesta, un selector inserta la frase en el texto (no la envía).
3. **"Sin responder".** Filtro en `/admin/comentarios`. Sin responder = conversación cuyo `ultimo_del_alumno_at` es posterior a `ultimo_del_profe_at` (o este es nulo), más las `entrenamiento_completado` con comentario o ficha cuyo día no tenga ningún mensaje del profe posterior a la notificación.
4. **"Ya lo vi".** Marcar leída la notificación ya existe (`leida_at`); se expone como acción en el renglón, sin responder.

## Parte D. Aviso al alumno (solo dentro de la app)

- **Tarjeta en Inicio** ("Rami te respondió sobre Semana 2 · Día 1"), una por conversación con algo sin leer, que lleva al día. Se alimenta de `diasSinLeer` que ya existe en `ProveedorConversacionesAlumno`; hay que sumar el nombre del día.
- **Puntito por ejercicio** en la pantalla del día para los ejercicios con respuesta del profe sin leer. "Leído" por ejercicio se deriva de abrir el hilo del día (se lee todo junto, como hoy): no hay estado de lectura por ejercicio.

## Parte E. Videos de técnica del alumno

El alumno adjunta un video corto a un mensaje anclado a un ejercicio para mostrarle al profe cómo lo hace. Prioridad: **no gastar storage**.

- **Compresión en el celular antes de subir**, sin librerías pesadas: WebCodecs (`VideoEncoder`) con `mp4-muxer`; si el navegador no lo soporta, `MediaRecorder` sobre un `<canvas>` como alternativa más lenta. Objetivo: 480p, ~700 kbps, sin audio, **máximo 20 s** (si dura más, se pide recortar antes). Tamaño esperado ~1,5–2 MB. Tope duro al subir: 6 MB.
- **Bucket privado** `conversacion-videos`, `file_size_limit` 6 MB, solo `video/mp4`. Ruta `{alumno_id}/{uuid}.mp4`. Subida con la sesión del alumno (policy de insert solo en su carpeta); lectura por URL firmada corta, con el mismo helper de firma que `lib/firma-imagenes.ts`. Quien lee: el alumno dueño y su `owner_admin_id` actual (función `es_responsable_de` existente).
- **Vencimiento**: el archivo se borra cuando vence o se borra la conversación. Un trigger al borrar `conversacion_mensajes` con `video_path` encola el borrado; la limpieza diaria de `pg_cron` ya existente además borra del bucket los objetos huérfanos. Un video no puede vivir más que su hilo (15 días).
- **Cuota por alumno**: máximo 3 videos vigentes por alumno; se valida en la función de envío.
- Sin audio, sin edición ni recorte dentro de la app en esta tanda: si pasa de 20 s se avisa y no se sube.

## Parte F. Ejercicios usados recientemente por alumno

En el constructor de rutina, cuando se arma el día de un alumno, el selector de ejercicios muestra para cada ejercicio una etiqueta "usado hace N sem" si ese alumno lo tuvo en alguna de sus rutinas de las últimas 6 semanas (sale de `rutina_ejercicios` de sus días, por `created_at` del día o semana, y de `sesion_ejercicios`), un orden "menos usados primero" y un interruptor "Ocultar usados en las últimas 6 semanas". Los que ya están en la rutina que se está editando se marcan aparte. Es solo ayuda visual: no bloquea ninguna elección. La consulta se hace una vez por alumno al abrir el constructor, no por ejercicio.

## Parte G. Mensaje previo del profe para cada día

`entrenamiento_dias.mensaje_previo` text null, ≤ 1000. El profe lo edita en `ControlDia`. Cuando el alumno elige el día, aparece arriba como tarjeta "Antes de empezar" con el texto; queda visible mientras el día no esté completado. Sin estado de lectura. Las plantillas no lo llevan.

## Parte H. Nota en los alumnos fijados

`admin_alumnos_fijados.nota` text null, ≤ 200. Al fijar se puede escribir un motivo ("le cargué solo 2 días, falta armar el resto"). En la lista de alumnos, los fijados muestran la nota debajo del nombre, editable en el lugar (tocar la nota, escribir, Enter). Desfijar borra la nota. La nota es del admin que fijó, igual que el pin.

## Versionado y salida

Una versión chica por parte que se suba (siguiente: 2.18). Orden de trabajo y de salida: **A → B → C → D → G → H → F → E** (E, la más pesada, al final). Cada parte es mergeable sola; el pin y la nota (H) y el mensaje previo (G) no dependen de los hilos.

## Riesgos conocidos

- La base es la de producción: toda migración se aplica antes de pushear y es aditiva.
- La compresión en el navegador es la parte con más riesgo de compatibilidad (iPhone viejo). Se prueba con un video real antes de darla por buena.
- Los mensajes iniciales de sesión se crean en `after()`: si fallan, el comentario sigue guardado en `sesion_ejercicios`, solo falta el hilo.
