# Conversación con el profe

Fecha: 2026-10-05. Versión de la app al subirlo: 2.15.

## Objetivo

Que el alumno y su profe responsable puedan hablar sobre un día de entrenamiento puntual: el alumno deja una duda antes de entrenar ("¿la sentadilla va con barra o mancuerna?") o el profe le contesta el comentario que dejó al terminar. Es una **conversación entre el alumno y su profesor responsable**, atada a un día, no un chat general. Las conversaciones son temporales: desaparecen solas después de 15 días sin actividad.

**Éxito:** el alumno escribe desde la pantalla del día y al profe le llega al botón verde sin recargar; el profe contesta desde el detalle del alumno y al alumno le aparece en vivo, con un puntito si no lo vio.

## Decisiones del usuario

| Tema | Decisión |
|---|---|
| Unidad | Una conversación por día de entrenamiento (alumno + Semana X · Día Y). |
| Quién la empieza | Cualquiera de los dos. El alumno, en cualquier día de su período vigente, terminado o no. El profe, en cualquier día del alumno. |
| Quién participa | Solo el alumno y su `owner_admin_id` **actual**. Ningún otro admin puede leer ni escribir. Si cambia el responsable, el nuevo ve y continúa las conversaciones vigentes. |
| Vencimiento | 15 días desde el **último mensaje**. Cada mensaje renueva el plazo de toda la conversación; sin actividad durante 15 días, desaparece completa. |
| Punto de partida | El comentario que el alumno deja al terminar (`sesiones.comentario`) se muestra arriba como inicio de la conversación. No se copia: sigue siendo del entrenamiento para siempre; lo que vence es solo la charla posterior. |
| Aviso al alumno | Solo dentro de la app: puntito de no leído y actualización en vivo. Sin mail. |
| Aviso al profe | Un tipo nuevo en el sistema de notificaciones (botón verde). |
| Lenguaje | En la interfaz del alumno es "Conversación con el profe". Nada de "chat" ni "mensajería". |
| Límite | 1 mensaje cada 15 segundos (ver Seguridad para el detalle). |
| Limpieza | `pg_cron`, una vez por día. |

## Fuera de alcance

- Mail o push al alumno.
- Adjuntos, fotos, audios, editar o borrar mensajes.
- Conversaciones que no sean de un día (generales).
- Que otro admin vea conversaciones ajenas, aunque pueda ver el detalle del alumno.

## Modelo de datos

Migración `supabase/migrations/<timestamp>_crear_conversaciones.sql`.

### `public.conversaciones`

Una fila por día con conversación vigente.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid, pk | |
| `alumno_id` | uuid, not null | FK `alumnos(id)` on delete cascade |
| `dia_id` | uuid, not null, **unique** | FK `entrenamiento_dias(id)` on delete cascade. Una conversación por día. |
| `ultimo_mensaje_at` | timestamptz, not null | Lo renueva cada mensaje. Vence cuando es anterior a `now() - 15 días`. |
| `ultimo_del_alumno_at` | timestamptz | Para saber si el profe tiene algo sin leer. |
| `ultimo_del_profe_at` | timestamptz | Para saber si el alumno tiene algo sin leer. |
| `leida_alumno_at` | timestamptz | Hasta cuándo leyó el alumno. |
| `leida_profe_at` | timestamptz | Hasta cuándo leyó el profe. Es de la conversación y no de un admin: si cambia el responsable, el nuevo la hereda. |
| `created_at` | timestamptz, not null | |

"Sin leer" para el alumno: `ultimo_del_profe_at > coalesce(leida_alumno_at, '-infinity')`. Al revés para el profe. Son comparaciones de columnas, sin contar mensajes.

**Por qué una tabla de conversaciones y no solo mensajes con `dia_id`:** el vencimiento y la lectura son de la conversación entera. Con una fila propia, "venció" y "sin leer" se resuelven con una columna, y borrarla se lleva los mensajes en cascada.

### `public.conversacion_mensajes`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid, pk | |
| `conversacion_id` | uuid, not null | FK `conversaciones(id)` on delete cascade |
| `alumno_id` | uuid, not null | Copia de la conversación. Sirve para que Realtime pueda filtrar por alumno (`alumno_id=eq.X`) y para que la RLS no tenga que ir a la conversación. |
| `autor` | text, not null | check `in ('alumno', 'profe')` |
| `autor_admin_id` | uuid | FK `admins(id)` on delete set null. Qué profe lo escribió (sirve si después cambia el responsable). Null si escribió el alumno. |
| `texto` | text, not null | check 1–1000 caracteres, sin espacios en los costados (mismo tope que Mensajes) |
| `created_at` | timestamptz, not null | La pone la base, nunca el cliente. |

Índices: `conversaciones(alumno_id)`, `conversaciones(ultimo_mensaje_at)` (limpieza), `conversacion_mensajes(conversacion_id, created_at)`, `conversacion_mensajes(alumno_id, created_at)`.

## Seguridad

### Escrituras: solo por funciones de la base

Nadie inserta ni actualiza estas tablas con su sesión: `revoke` de insert/update/delete para `anon` y `authenticated`. Todo pasa por dos funciones `security definer`, que el navegador llama por RPC con su sesión:

- **`enviar_mensaje_conversacion(p_dia_id uuid, p_texto text)`**, en una sola transacción:
  1. Decide quién escribe con `auth.uid()`, **nunca con algo que mande el cliente**.
     - Es **el alumno** si el día es suyo, está activo y el día es de su período vigente (no archivado y dentro de las fechas). Es la misma regla que ya usa la policy "alumno lee sus propios dias".
     - Es **el profe** si es el `owner_admin_id` actual del alumno dueño del día.
     - Si no es ninguno de los dos, error.
  2. Si escribe el alumno, aplica el límite de un mensaje cada 15 segundos, con advisory lock por alumno (mismo patrón que `app_comentarios`).
  3. Si la conversación del día existe pero ya venció (la limpieza todavía no corrió), la borra antes: el mensaje empieza una conversación nueva y no revive la vieja.
  4. Crea la conversación si no existe (upsert por `dia_id`), inserta el mensaje y actualiza `ultimo_mensaje_at` y `ultimo_del_<autor>_at`. Quien escribe queda con lo suyo leído.
  5. Si escribió el alumno, crea la notificación para el responsable (ver Notificaciones).
  6. Devuelve el mensaje creado.
- **`marcar_conversacion_leida(p_conversacion_id uuid)`**: con la misma regla de quién es quién, pone `leida_alumno_at` o `leida_profe_at = now()`. Si es el profe, también marca como leídas sus notificaciones de esa conversación.

**Por qué funciones y no policies de INSERT/UPDATE:**
- Quién es el autor, el chequeo de responsable y la creación de la conversación tienen que ser atómicos y no depender del cliente.
- La notificación al profe la tiene que crear la base: el alumno no puede escribir en `notificaciones`.
- Las dos marcas de lectura están en la misma fila y son del mismo rol (`authenticated`). Con permisos por columna no se puede impedir que el alumno toque la del profe; la función sí.

Es la lección de `app_comentarios`: un límite o un dato que se apoya en columnas que manda el cliente no limita nada.

### Lecturas: RLS

- **`conversaciones`, select:**
  - el alumno ve las suyas: `alumno_id = auth.uid()`;
  - el admin ve las de los alumnos de los que es responsable **hoy**: `exists (alumnos a where a.id = alumno_id and a.owner_admin_id = auth.uid())`;
  - en los dos casos, solo las vigentes: `ultimo_mensaje_at > now() - interval '15 days'`.
- **`conversacion_mensajes`, select:** la misma regla, por `alumno_id` y la conversación vigente.
- **Cambio de responsable:** como la policy mira `owner_admin_id` en cada consulta, el acceso cambia en el acto. El nuevo ve todo lo vigente; el anterior deja de ver.

### Decisiones de seguridad que aparecieron (para revisar)

1. **El límite de 15 s es solo para el alumno.** Al profe no lo limito, porque está autenticado como admin y es de confianza. Además, con 15 s entre mensajes no podría mandar "Sí." y enseguida "y bajá el peso". Si lo querés también para el profe, es una línea.
2. **Los admins que no son responsables no ven el contenido**, aunque sigan viendo el detalle del alumno, como hoy. En su lugar el detalle muestra: "La conversación con el profe es entre {alumno} y su responsable ({nombre})."
3. **Las notificaciones de mensajes del responsable anterior se borran al cambiar de responsable.** Llevan una preview del texto del alumno, y con la regla de "solo el responsable" no debería seguir viéndolo. Las de "terminó su entrenamiento" no se tocan: quedan con quien las recibió, como ya decidimos.
4. **El alumno solo escribe en días de su período vigente.** En un período archivado no puede empezar ni seguir una conversación. El profe sí puede escribir en días archivados.
5. **El texto se guarda y se muestra como texto plano:** sin links clickeables ni formato. React lo escapa.
6. **Si se borra el día, se va su conversación** (cascade). Si se reabre el día (se borra la sesión), la conversación sigue, porque es del día.

## Notificaciones al profe

Tipo nuevo `mensaje_alumno` en `notificaciones` (sumar al CHECK) y en `REGISTRO_NOTIFICACIONES`:

- Título: "{nombre} te escribió sobre Semana 1 · Día 2." Cuerpo: preview del mensaje (140 caracteres).
- `datos`: `{ conversacionId, diaId, numeroSemana, numeroDia, nombreDia }`. Link: `/admin/entrenamientos/alumnos/{alumnoId}?dia={diaId}`, el mismo destino que ya existe.
- **Una sola no leída por conversación:** si el alumno manda tres mensajes seguidos, la función borra la notificación no leída anterior de esa conversación antes de crear la nueva. En el navegador, `agregarNotificacion` reemplaza la que tenga la misma conversación en vez de sumar otra, así el badge cuenta conversaciones con algo nuevo y no mensajes.
- Cuando el profe abre la conversación, `marcar_conversacion_leida` marca esas notificaciones como leídas y el botón verde se actualiza.
- Trigger AFTER DELETE en `conversaciones` (por vencimiento, por borrar el día o el alumno) que borra sus notificaciones `mensaje_alumno`. Es el mismo patrón que con `sesiones`.
- Cuando escribe el profe no se crea ninguna notificación: el alumno no tiene campana. Su "sin leer" sale de las marcas de la conversación.

## Limpieza: `pg_cron`

- La migración habilita `pg_cron` (hoy disponible pero no instalada) y programa un trabajo diario a las 06:00 UTC (03:00 en Argentina): `delete from public.conversaciones where ultimo_mensaje_at < now() - interval '15 days'`. Los mensajes se van en cascada y las notificaciones por el trigger.
- No depende de que la tarea corra a horario: la RLS ya esconde lo vencido, y `enviar_mensaje_conversacion` no revive una conversación vencida.
- No suma invocaciones de Vercel ni un cron más en `vercel.json`.

## Realtime

Se suma `conversacion_mensajes` a la publicación `supabase_realtime`. La RLS de Realtime es la misma de select. Como aprendimos con las notificaciones, se espera `supabase.realtime.setAuth()` antes de suscribir.

- **Alumno:** una suscripción en la sección Entrenamiento a los INSERT con `alumno_id=eq.{su id}`. Con eso se actualizan la conversación abierta, el puntito del día y el de la navegación.
- **Profe:** mientras tiene abierta la conversación de un día, una suscripción a `conversacion_id=eq.{id}`. Los mensajes nuevos de otros alumnos ya le llegan por el botón verde (INSERT en `notificaciones`).

## Código

- **`lib/conversaciones.ts`** (puro, con tests): tipos, `mapearMensaje`, `estaVencida`, `tieneSinLeer(conversacion, lado)`, agrupado de mensajes por día para la vista, recorte del texto.
- **`lib/conversaciones-datos.ts`** (servidor y navegador, reciben el cliente con sesión):
  - `consultarConversacionDelDia(supabase, diaId)` → conversación + mensajes;
  - `consultarSinLeerAlumno(supabase, alumnoId)` → ids de días con algo nuevo del profe;
  - `enviarMensaje(supabase, diaId, texto)` y `marcarLeida(supabase, conversacionId)`, que llaman a las RPC.
- **`lib/notificaciones.ts`:** tipo `mensaje_alumno` en el registro, con una `clave` opcional por tipo (`conversacionId`) que usa `agregarNotificacion` para reemplazar en vez de sumar.
- **`components/conversacion/ConversacionDelDia.tsx`** (compartido): la lista de mensajes con el comentario de inicio arriba, el campo para escribir con contador de caracteres y el aviso de "Esperá unos segundos" si salta el límite. Recibe quién mira (`alumno` | `profe`) para alinear y nombrar las burbujas.
  - Del lado del alumno el título es "Conversación con el profe".
  - Del lado del profe es "Conversación con {nombre}".
  - Debajo de la conversación va una línea chica: "Se borra sola 15 días después del último mensaje".
- **Alumno:**
  - `EntrenamientoDashboard` muestra la tarjeta al final del día, tanto en `RegistrarEntrenamiento` como en `PlanSoloLectura`.
  - El puntito va en el botón del día y en "Entrenamiento" de la barra de `NavEntrenamientos`; el layout trae los días con algo sin leer.
  - Al abrir un día con algo sin leer se marca leído.
- **Profe:**
  - `ControlDia` muestra la tarjeta debajo de "¿Cómo se sintió?", solo si el admin es el responsable; si no, el aviso del punto 2.
  - En la página Comentarios, los renglones de "terminó su entrenamiento" con comentario llevan "Responder", que va al mismo link.
  - Al abrir la conversación se marca leída.

## Errores

| Caso | Qué pasa |
|---|---|
| El alumno escribe dos veces en menos de 15 s | La función responde `ritmo_limitado`; la tarjeta muestra "Esperá unos segundos" y conserva el texto. |
| El admin no es el responsable (cambió en el medio) | La función rechaza; el aviso dice que la conversación es con el responsable. |
| La conversación venció mientras estaba abierta | Lo próximo que se mande arranca una conversación nueva; al recargar ya no se ve la vieja. |
| Se corta Realtime | Al volver a la pestaña se pide la conversación de nuevo (mismo criterio que la campana). |

## Tests

- Unitarios de `lib/conversaciones.ts` y del reemplazo por `clave` en `agregarNotificacion`.
- SQL con rollback, con los roles reales (`authenticated` con el `sub` de cada uno):
  - el alumno escribe en su día y no en el de otro;
  - no escribe en un día archivado ni estando inactivo;
  - el límite de 15 s;
  - el profe responsable escribe y el no responsable no lee ni escribe;
  - después de cambiar el responsable, el anterior deja de ver;
  - nadie inserta directo en las tablas;
  - el alumno no puede marcar la lectura del profe;
  - una conversación vencida no se ve y escribir en ella arranca otra;
  - borrar la conversación borra sus notificaciones;
  - una sola notificación no leída por conversación.
- E2E con Playwright, con las cuentas de prueba como la vez pasada: el alumno pregunta antes de terminar, al profe le llega al botón verde, contesta, al alumno le aparece en vivo con puntito, y el alumno lo lee.

## Entrega

Rama nueva desde `main`. Migración aplicada a producción antes del push. `VERSION_APP` sube a 2.15.

## Cambios al implementar

Decididos al construir; el resto del spec quedó como estaba.

- **Las dos funciones reciben `p_como` (`'alumno'` o `'profe'`).** La base no puede deducir con `auth.uid()` en qué rol actúa quien llama: el usuario del propio profe es a la vez el alumno "zzzpablo vozzi" y su responsable (mismo id). Por eso lo declara la vista y la base verifica que corresponda (`conversacion_verificar_acceso`): como alumno, que el día sea suyo (y, para escribir, de su período vigente); como profe, que sea el responsable actual. Una cuenta no puede actuar en un rol que no le corresponde.
- **`es_responsable_de(alumno_id)`**, función `security definer`, para la policy del responsable: el admin no puede leer `alumnos` con su sesión (esa tabla solo deja al alumno leer su fila), así que un `exists` directo daba siempre falso. Se encontró en la prueba en seco con roles reales.
- **Notificación pendiente que se actualiza:** como la base la actualiza en vez de crear otra, el botón verde también escucha los UPDATE de `notificaciones` (`actualizarNotificacion`): la pendiente sube arriba sin sumar al número, y una leída desde otra pestaña sale de la lista.
- **El alumno recibe los puntitos por un proveedor** (`ProveedorConversacionesAlumno`, en el layout de Entrenamiento): un solo estado con los días sin leer, una sola suscripción, y la barra de abajo y los botones del día lo leen. Mientras un día está abierto, lo que llega ahí se lee al llegar y no enciende el puntito.
- **Comentarios (admin):** los renglones de "terminó su entrenamiento" con comentario llevan "Responder", que va al mismo día.
- **"Enviar" a la izquierda en el panel del profe:** el botón verde flota abajo a la derecha y se pisaba con él.
