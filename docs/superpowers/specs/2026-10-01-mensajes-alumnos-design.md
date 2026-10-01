# Mensajes de alumnos: sugerencias de mejora y reporte de bugs

Fecha: 2026-10-01. Versión de la app al subirlo: 2.08.

## Objetivo

Que un alumno pueda mandarle al profe una sugerencia de mejora de la app o el aviso de que algo no funciona, y que Rami los vea en una bandeja del admin donde los puede ir marcando (leído, aprobado, resuelto, descartado). Hoy no hay ningún canal: lo que el alumno encuentra se pierde o llega por WhatsApp sin contexto.

**Éxito:** un alumno envía un mensaje desde el Perfil en menos de 20 segundos; Rami lo ve en `/admin/mensajes` con la versión de la app, la pantalla y el dispositivo del alumno, y le cambia el estado con un clic.

## Fuera de alcance

- El alumno no ve el estado ni una respuesta de lo que mandó.
- Sin adjuntos ni capturas de pantalla.
- Sin mail ni notificación push al profe: se entera por el número de "Nuevos" en el Inicio del admin.
- Sin buscador de texto en la bandeja.

## Base de datos

Migración aditiva `supabase/migrations/<timestamp>_crear_app_comentarios.sql`. No toca ninguna tabla existente.

Tabla `public.app_comentarios`:

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid, pk | `gen_random_uuid()` |
| `alumno_id` | uuid, not null | FK a `alumnos(id)`, `on delete cascade` |
| `tipo` | text, not null | check: `sugerencia` o `bug` |
| `mensaje` | text, not null | check: 1 a 1000 caracteres, sin espacios en los costados |
| `estado` | text, not null, default `nuevo` | check: `nuevo`, `leido`, `aprobado`, `resuelto`, `descartado` |
| `version_app` | text | versión de `lib/version.ts` al enviar |
| `pantalla` | text | ruta donde estaba el alumno, máx. 200 caracteres |
| `dispositivo` | text | user agent recortado, máx. 300 caracteres |
| `created_at` | timestamptz, not null | default `now()` |

Checks de coherencia: `aprobado` solo con `tipo = 'sugerencia'` y `resuelto` solo con `tipo = 'bug'`.

Índices: `(estado, created_at desc)` para la bandeja y `(alumno_id, created_at desc)` para el límite de ritmo y para las FK.

### Límite de ritmo: un mensaje cada 15 segundos por alumno

Se aplica en la base, no solo en la app, porque el alumno puede llamar a la acción del servidor sin pasar por la pantalla.

- Trigger `before insert` que llama a `public.app_comentarios_limitar_ritmo()`.
- La función es `security definer` con `search_path = pg_catalog, public`: el alumno no tiene policy de SELECT sobre la tabla, así que con permisos de invocador no vería sus propios mensajes y el límite nunca saltaría.
- Toma un lock por alumno (`pg_advisory_xact_lock`) antes de contar, para que dos envíos simultáneos se turnen y no pasen los dos.
- Se descartó reusar `lib/rate-limit.ts` (`permitir()`): cuenta por ventana fija y solo protege la acción del servidor, y el alumno podría insertar directo con su sesión saltándolo.
- Si existe un mensaje del mismo `alumno_id` con `created_at > now() - interval '15 seconds'`, lanza `raise exception 'ritmo_limitado'`. El número vive en dos lugares que hay que mantener iguales: este intervalo y `SEGUNDOS_ENTRE_MENSAJES` en `lib/mensajes-alumnos.ts`, que usa el texto del error.
- Se le revoca `execute` a `public`, `anon` y `authenticated`: el trigger la ejecuta igual, y nadie la llama a mano.

### RLS

- **Insert:** `authenticated`, con `(select auth.uid()) = alumno_id` y que exista el alumno en `alumnos` y esté `activo`.
- **Select, update y delete del alumno:** ninguno. No lee ni edita nada.
- **Admin:** policy `for all` con `exists (select 1 from public.admins where id = (select auth.uid()))` en `using` y `with check`.

La migración se aplica en la Supabase real (la misma de producción) **con OK previo**, antes de pushear el código.

## Lado del alumno

**Perfil** (`app/entrenamientos/perfil/page.tsx`): sección nueva "Ayuda", título "Sugerencias y errores", con `id="ayuda"` para poder enlazarla. Va entre "Novedades" y "Contraseña".

Componente `FormularioMensaje` (client, `app/entrenamientos/perfil/FormularioMensaje.tsx`):
- Selector de dos opciones: "Sugerencia" y "Algo no funciona".
- Textarea con contador `n/1000` y botón "Enviar", deshabilitado si el texto no valida o mientras envía.
- Al enviar con éxito: aviso "Gracias, ya le llegó al profe" y el campo se limpia.
- Si el servidor responde que se envió otro hace menos de 15 segundos: muestra "Podés enviar un mensaje cada 15 segundos. Probá de nuevo en un momento." y **conserva el texto**, para no perder lo escrito.
- La versión, la pantalla y el dispositivo no se piden: se arman solos. La versión sale de `lib/version.ts`; el dispositivo, del header `user-agent` que lee el servidor (`headers()`); la pantalla, de `?desde=` en la URL del Perfil. Esa pantalla se valida en el servidor: solo se acepta una ruta propia de la app, porque la URL se puede escribir a mano. Si el alumno llega al Perfil sin `?desde=`, la pantalla guardada es el propio Perfil. (`document.referrer` no sirve: no se actualiza en la navegación interna de Next.)

**Pie de página** (`app/layout.tsx`): link "Reportar un problema" junto a "Términos y condiciones", que lleva a `/entrenamientos/perfil?desde=<ruta actual>#ayuda`. El layout raíz no conoce la sesión y volverlo async sumaría una consulta por página, así que el link se decide por la ruta: se oculta en `/admin` y `/login`, y se muestra en el resto.

**Acción del servidor** `enviarMensajeAction(tipo, mensaje, pantalla)` en `app/entrenamientos/perfil/actions.ts` (archivo nuevo: hoy el Perfil solo tiene `page.tsx`). El formulario vive al lado, en `app/entrenamientos/perfil/FormularioMensaje.tsx`.
- Valida con `validarMensaje` (abajo); `alumno_id` sale de `auth.getUser()`, nunca del cliente.
- Normaliza `pantalla` (solo rutas propias) y recorta `pantalla` y `dispositivo` a su largo máximo.
- Inserta sin `.select()` (el alumno no tiene policy de lectura).
- Traduce errores: `ritmo_limitado` en el mensaje → texto de los 15 segundos; cualquier otro → "No se pudo enviar. Probá de nuevo."

## Lado de Rami (admin)

**Pantalla** `/admin/mensajes` (`app/admin/mensajes/page.tsx` + `PanelMensajes.tsx`), siguiendo el patrón de `app/admin/nutricion/sugerencias/`.

- Chips de estado con contador: Nuevos, Leídos, Aprobados, Resueltos, Descartados. Abre en "Nuevos".
- Filtro de tipo: Todos, Sugerencias, Bugs.
- Cada mensaje es una tarjeta: tipo, nombre y mail del alumno, fecha, texto completo (respeta saltos de línea), y la pantalla, versión y dispositivo en letra chica.
- Botones de estado por tipo: sugerencia → Leído, Aprobado, Descartado; bug → Leído, Resuelto, Descartado. El estado actual se ve marcado y se puede volver a cualquiera de los válidos para ese tipo, incluido "Nuevo".
- Cambiar de estado actualiza la tarjeta en el lugar (si deja de coincidir con el filtro, sale de la lista) y muestra un aviso.

**Navegación e Inicio:** entrada "Mensajes" en `app/admin/layout.tsx` y tarjeta en `app/admin/page.tsx` con el número de mensajes en estado `nuevo` y un link "Revisar", como la de sugerencias de recetas.

**Acción** `cambiarEstadoMensajeAction(id, estado)` en `app/admin/mensajes/actions.ts`: valida UUID y estado, verifica que el estado sea válido para el tipo del mensaje (lee el tipo antes de actualizar) y hace `update`. La RLS y los checks de la tabla son la última barrera.

## Código compartido

`lib/mensajes-alumnos.ts` (sin `server-only`, lo usan cliente y servidor):
- Constantes: `LARGO_MAXIMO_MENSAJE = 1000`, tipos y estados, y `ESTADOS_POR_TIPO`.
- `validarMensaje(tipo, texto)`: limpia los espacios de los costados, rechaza vacío, más de 1000 caracteres y tipo desconocido.
- `estadosPermitidos(tipo)` y `esEstadoValido(tipo, estado)`.

`lib/mensajes-alumnos-datos.ts` (`server-only`): `listarMensajesAdmin()` y `contarMensajesNuevos()`, con el mismo estilo que `lib/nutricion-sugerencias.ts`.

## Pruebas

- **Vitest** (`lib/mensajes-alumnos.test.ts`): validación del texto (vacío, límite justo, límite más uno, espacios, tipo inválido) y combinaciones tipo/estado (`aprobado` solo en sugerencias, `resuelto` solo en bugs, `leido`, `descartado` y `nuevo` en ambos).
- **SQL con rollback sobre la base real**, como alumno de prueba: inserta lo propio; no puede insertar a nombre de otro; no lee ni edita ni borra; el segundo mensaje dentro de los 15 segundos falla con `ritmo_limitado`; pasados los 15 segundos (simulado moviendo `created_at` del primero) entra; los checks rechazan `aprobado` en un bug y `resuelto` en una sugerencia; el admin sí lee y cambia el estado. No debe quedar ningún dato.
- **TypeScript, ESLint y `next build`.**
- **A ojo, en pantalla:** el formulario en el Perfil con un alumno real y la bandeja con el admin. Sin login de alumno en la sesión de desarrollo, la UI del alumno se mira con una ruta de prueba o la prueba manual del usuario.

## Riesgos y decisiones

- El límite de ritmo es por alumno, no por IP ni por dispositivo: alcanza porque todos tienen cuenta.
- Los mensajes de la cuenta "Alumno de Prueba" llegan igual a la bandeja. Cuentan como un mensaje más.
- Si el alumno es borrado, se borran sus mensajes (`on delete cascade`).
- El texto lo escribe el alumno: se muestra siempre como texto, nunca como HTML.
