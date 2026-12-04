# Agenda de antropometrías (Rami carga los turnos)

Fecha: 2026-12-04

## Intención

El turnero de antropometrías deja de ser público. Ahora es una herramienta de Rami: él define cuándo atiende, anota a cada paciente en un horario y, por cada turno, tiene un recordatorio listo para mandar **a mano** por WhatsApp. No se manda nada automático.

La página `/admin/turnos` se reescribe en el mismo lugar. Tiene que ser fácil de leer, con un buen calendario y los próximos turnos a la vista, y rápida para cargar datos desde el celular. Para la parte visual se usan las skills de UX/UI (impeccable, emil-design-eng y afines).

## Estado actual (lo que se reemplaza)

- Hay un turnero público en `/antropometria`, `/turnos` y `/turnos/mi-turno`: el cliente elige un horario libre, deja nombre, mail, celular y DNI, y recibe códigos por mail para cambiar o cancelar (`lib/turno-sesion.ts`, tabla `turno_accesos`, función SQL `reprogramar_turno`).
- En `/admin/turnos`, `TurnosPanel.tsx` genera horarios (días + franja + duración), lista los reservados (los 5 primeros más un buscador), permite liberar turnos y tiene un historial por rango de fechas. `ClientesAntropometria.tsx` lista clientes y sube o manda resultados en PDF.
- El cron diario `/api/cron/recordatorio-turnos` (en `vercel.json`) manda un mail de recordatorio el día anterior.
- Base al 2026-12-04: 23 turnos, 5 reservados (ninguno futuro), 2 libres futuros (5/12), 5 clientes (el último de julio). La migración no pone en riesgo nada en uso.
- `turnos_antropometria`: `fecha`, `hora`, `estado` (`disponible|reservado|cancelado`), `cliente_id` (FK sin cascade), `UNIQUE (fecha, hora)`.
- `antropometria_clientes`: `nombre`, `email` (NOT NULL), `telefono` (NOT NULL), `dni` (nullable).

## Objetivos

1. **Cargar horarios.** Rami elige uno o varios días, la franja ("de 12 a 15") y la duración de cada turno, y se generan los horarios libres. Lógica que ya existe en `crearBloqueTurnos`.
2. **Agregar un horario suelto** a un día, para un paciente que acordó una hora fuera de la grilla (resuelve la desventaja de la opción A).
3. **Anotar a un paciente** en un horario libre: buscar uno existente por nombre o celular, o crear uno nuevo en el momento. Lo único obligatorio es **nombre y celular**; mail y DNI son opcionales.
4. **Recordatorio por turno**: un **ícono de copiar** en cada turno; al tocarlo se copia el texto de la plantilla (abajo) con el nombre, día y hora del paciente. Al lado, el ícono de WhatsApp abre el chat con ese número (`https://wa.me/549{telefono}`, como hoy). Si hace falta cambiar algo, Rami lo edita en WhatsApp antes de mandar (pedido de Rami en audio, 2026-12-04: "que salga como un ícono nomás, lo aprieto y se copia el mensaje").
5. **Ver de un vistazo** qué recordatorios faltan mandar: cada turno muestra si ya se copió.
5b. **Cobro en Finanzas** (pedido de Rami: "que me vaya cargando el monto en las ganancias"): ver sección "Cobro".
6. **Gestionar un turno reservado**: cambiar de paciente, moverlo a otro horario libre y cancelarlo (el horario vuelve a quedar libre).
7. **Quitar horarios libres**: uno solo o todos los libres de un día.
8. Mantener la sección de **clientes y resultados en PDF** tal como funciona hoy, y sumar la edición de sus datos (nombre, celular, mail, DNI).

## No objetivos

- Ninguna pantalla pública para reservar, ver o cancelar turnos.
- Ningún mail ni mensaje automático por turnos (ni confirmación, ni recordatorio, ni cancelación).
- Integración con la API de WhatsApp: se usa el link `wa.me` y Rami aprieta enviar.
- Vincular clientes de antropometría con alumnos de entrenamiento (siguen siendo tablas separadas, como hoy).
- Cobros: el ingreso por antropometría sigue registrándose en Finanzas como hasta ahora.

## Antigoals (lo que lo haría fracasar aunque funcione)

- Que anotar a un paciente lleve más de unos pocos toques desde el celular.
- Que el recordatorio se mande solo, o que salga con datos de otro turno.
- Que queden links o páginas públicas que expongan datos de pacientes.

## Enfoques considerados

- **A. Grilla de horarios + Rami asigna al paciente (elegido por el usuario).** Se generan los horarios libres y en cada uno se anota a un paciente. Reutiliza el generador y la vista por día, y deja ver los huecos. Para un horario fuera de la grilla se agrega un horario suelto (objetivo 2).
- B. Turno suelto, sin grilla: paciente + día + hora. Es más simple, pero no muestra huecos ni avisa si dos turnos se pisan.
- C. Grilla + turno suelto como flujos separados. Es más pantalla para un uso poco frecuente; A con "horario suelto" cubre lo mismo.

## Plantilla del recordatorio

Texto tomado de la captura que pasó el usuario (mensaje real de Rami). Se corrige solo el espaciado del encabezado (`Martín– Viernes 4| 12:30hs` pasa a `Martín – Viernes 4 | 12:30 hs`) y no se toca nada más:

```
📐 Recordatorio para tu antropometría {nombre} – {día} | {hora} hs 📊

Para que la evaluación salga lo más precisa posible 👇🏽

• Hombres: venir con short corto.
• Mujeres: calza corta y top deportivo.

⚠️ No utilizar crema corporal, aceites ni lociones antes de asistir.

🕒 Te pido, por favor, asistir puntualmente al horario asignado para respetar la organización de todos los turnos.

📍 Dirección: Local Aura
Mariano Moreno esquina San Luis, Barrio Armada Nacional, Jesús María.

¡Muchas gracias! 🙌🏽
```

- `{nombre}`: el **primer nombre** del paciente ("Martín", no "Martín Pérez").
- `{día}`: día de la semana con mayúscula y número del mes ("Viernes 4"). Si el turno es en otro mes que el actual, igual va solo el número, como en la captura.
- `{hora}`: "12:30".
- La plantilla vive en código (`lib/`), con una función pura que arma el texto y tests.
- Lo editado por turno **no se guarda**: al abrir el recordatorio otra vez se arma de nuevo desde la plantilla. Si Rami necesita cambiar la plantilla para siempre (por ejemplo, otra dirección), se cambia en el código.

## Estado "recordatorio enviado"

- Columna nueva `turnos_antropometria.recordatorio_enviado_en timestamptz null`.
- Se marca al tocar el ícono de **copiar** (no hay forma de saber si efectivamente se envió; copiar es la mejor señal).
- Se ve como un tilde "Recordatorio enviado" en el turno; si no está, "Falta recordatorio" resaltado.
- Se puede desmarcar a mano.
- Si el turno cambia de horario o de paciente, la marca se borra (el recordatorio viejo ya no sirve).

## Cobro (enfoque A, elegido por el usuario)

- Después del turno (o antes, si pagó por adelantado), Rami toca **Cobrado** en el turno reservado. Se abre una hoja chica con el monto ya puesto y editable, y al confirmar se crea un ingreso en Finanzas.
- Monto sugerido: el último cobro de un turno; si no hay ninguno, el último ingreso de antropometrías dividido por su cantidad (hoy, $40.000); si tampoco hay, vacío.
- El ingreso es una fila de `finanzas_ingresos_extra` con `concepto = 'antropometria'`, `cantidad = 1`, `fecha` = fecha del turno, `admin_id` = el admin que cobra y `turno_id` = el turno (columna nueva, única). Así aparece solo en Finanzas, en "Antropometrías", con "N realizadas".
- El turno muestra "Cobrado $40.000". **Deshacer cobro** borra ese ingreso.
- Al cancelar un turno cobrado, la confirmación avisa que también se borra el ingreso, y se borra. Al moverlo, el ingreso se pasa al turno nuevo y toma su fecha. Al cambiar de paciente, el ingreso se queda.
- Si el ingreso se borra desde Finanzas, el turno vuelve a "sin cobrar" solo, porque se lee por `turno_id`.
- Antigoal: que se cobre dos veces el mismo turno (lo impide el índice único sobre `turno_id`).
- Aviso a Rami: dejar de cargar a mano el total del día de antropometrías en Finanzas, porque se duplicaría.

## Pantalla `/admin/turnos` (reescrita)

Orden de arriba hacia abajo, pensado para celular primero y en dos columnas desde `lg`:

1. **Encabezado** (`EncabezadoAdmin`, eyebrow "Antropometrías", título "Turnos") y botón **Cargar horarios**.
2. **Próximos turnos**: los reservados desde ahora, agrupados por día ("Hoy", "Mañana", "Viernes 4 de diciembre"). Cada fila muestra hora, nombre y celular, el estado del recordatorio y una acción principal: **Recordatorio**. Desde la fila se llega a cambiar, mover o cancelar. Si no hay ninguno, un estado vacío que invite a cargar horarios.
3. **Calendario mensual**: en cada día con horarios, una marca que distingue *todo libre*, *parcialmente ocupado* y *completo*, con el número de reservados legible. Hoy destacado. Flechas de mes y "Hoy".
4. **Detalle del día** (al tocar un día): la lista de horarios en orden. Los libres tienen "Anotar paciente" y quitar; los reservados muestran al paciente con Recordatorio, Cambiar, Mover y Cancelar. Abajo, "Agregar horario" y "Quitar libres del día". Sirve también para días pasados (reemplaza al historial por rango).
5. **Clientes** (la sección actual de clientes y resultados PDF), con edición de datos.

**Cargar horarios** abre una hoja o modal con: días (selector en calendario, varios a la vez), desde, hasta y duración. Muestra una vista previa ("se van a crear 6 horarios: 12:00, 12:30…") antes de confirmar. Los horarios que ya existen se saltean, como hoy.

**Anotar paciente** abre una hoja con un buscador de clientes existentes (nombre o celular). Si no aparece, un formulario corto (nombre, celular y, plegados, mail y DNI). Al guardar, ofrece abrir el recordatorio enseguida.

**Recordatorio**: el ícono de copiar copia el texto directo y muestra un aviso "Mensaje copiado para {nombre}". No hay hoja intermedia.

El Inicio del admin (`app/admin/page.tsx`) mantiene su tarjeta "Próximos turnos" y su atajo; se ajusta el texto del atajo si hace falta ("Cargar turnos" → "Turnos de antropometría").

## Cambios en la base (migración en `supabase/migrations/`)

- `antropometria_clientes.email` pasa a nullable.
- `turnos_antropometria.recordatorio_enviado_en timestamptz null`.
- `finanzas_ingresos_extra.turno_id uuid null references turnos_antropometria(id) on delete set null`, con índice único parcial (`where turno_id is not null`).
- `turnos_antropometria.cliente_id`: se mantiene `on delete` sin cascade (no se borran clientes desde esta pantalla).
- Se borra lo que sólo servía al flujo público: tabla `turno_accesos`, función `reprogramar_turno`, función `limpiar_seguridad_turnos` (o se reduce a limpiar sólo `rate_limits`, que sí usan los logins), y cualquier policy o grant de `anon`/`authenticated` sobre `turnos_antropometria` y `antropometria_clientes`. Todo el acceso queda por service role detrás de `getAdminActual()`.
- Se aplica con el MCP de Supabase sobre la base real (el `.env.local` apunta a producción): migración primero, push después.

## Lo que se borra del código

- `app/antropometria/`, `app/turnos/` (páginas, actions, layout), `lib/turno-sesion.ts`, `lib/validacion-turno.ts` (si nada más lo usa).
- `app/api/cron/recordatorio-turnos/` y su entrada en `vercel.json`.
- En `lib/resend.ts`: `enviarConfirmacionTurno`, `enviarCancelacionTurno`, `enviarReprogramacionTurno`, `enviarCodigoTurno` y `enviarRecordatorioTurno`. **Se queda** `enviarResultadoAntropometria`.
- En `lib/turnos.ts`: lo público (`getTurnosDisponibles`, `reservarTurno`, `obtenerTurnoDeCliente`, `reprogramarTurnoDemo` y la rama de `liberarTurno` con `clienteIdEsperado`).
- Entradas de `/turnos` y `/antropometria` en `components/BackButton.tsx`.
- Redirección de `/antropometria`, `/turnos` y `/turnos/mi-turno` a `/` en `next.config.ts`, por si alguien tiene el link viejo.
- Textos legales: en `app/privacidad` y `app/terminos`, sacar lo de reservar y cancelar turnos online y los recordatorios automáticos. Mantener que se guardan los datos de la evaluación.

## Restricciones

- Next.js de este repo: leer la guía correspondiente en `node_modules/next/dist/docs/` antes de escribir código (AGENTS.md).
- Server actions con `getAdminActual()` y `supabaseAdmin`, como `app/admin/turnos/actions.ts` hoy.
- Fechas en hora de Argentina (`lib/fecha.ts`); "próximos" = fecha y hora todavía no pasadas (`esTurnoFuturo`).
- Paleta y componentes existentes (tokens `surface`, `ink`, `blue-light`…, `useConfirm`, `HelpButton`, `EncabezadoAdmin`). Nada de copy prescriptivo sobre el cuerpo en la UI; el texto del recordatorio es de Rami y va tal cual.
- Celular: se guarda como hoy (sin 549), y el link lo arma igual que el botón actual (`wa.me/549{telefono}`). Normalizar lo que se tipea (sacar espacios, guiones, 0 y 15) para que el link funcione.
- Versión: `lib/version.ts` → 2.55.
- Trabajo directo en `main` local; el push pide OK.

## Decisiones tomadas tras la revisión (decisión de Claude, a confirmar con el usuario)

- **Más de un turno futuro por paciente: se permite.** En producción existe el trigger `trg_un_turno_futuro_por_cliente`, que lo impedía para el flujo público. Ahora quien anota es Rami (por ejemplo, un control ya agendado), así que la migración lo borra. Al anotar a un paciente que ya tiene un turno futuro se muestra un aviso ("Ya tiene turno el viernes 4 a las 12:30") que no impide guardar.
- **Mover = función SQL atómica** (`mover_turno_antropometria(origen, destino)`, sólo para service role): en una transacción ocupa el destino libre con el paciente, libera el origen, limpia `recordatorio_enviado_en` y pasa el ingreso cobrado (si hay) al destino con la fecha del destino. Así nunca queda el paciente sin turno ni dos turnos ocupados a medias.
- **Celular: 10 dígitos con característica, sin 0 ni 15** (los 5 clientes actuales ya están así: 3525… / 3528…). El campo lo pide con un ejemplo ("3525 412345"). El normalizador saca espacios, guiones, paréntesis, un `+54`/`549`/`54` adelante y un `0` inicial; si no quedan 10 dígitos, muestra un error y no adivina. No se intenta sacar el "15" del medio.
- **Turnos pasados: sólo lectura.** En días pasados se ven los pacientes, pero sin Cancelar, Mover ni Recordatorio. **Excepción:** Cobrado / Deshacer cobro se puede usar en turnos pasados (se cobra después del turno). Así no se alteran las estadísticas (`lib/estadisticas.ts` cuenta los reservados pasados como antropometrías hechas). No se registra el "no vino" (queda fuera).
- **Resultados a clientes sin mail:** el botón "Enviar por mail" aparece deshabilitado con la aclaración "Sin mail cargado". Al lado hay un "Descargar PDF" para que Rami lo mande él por WhatsApp. Se agrega la descarga si hoy no existe.

## Queda a criterio del que construye

- Componentes y estructura de archivos de la página nueva; si `TurnosPanel.tsx` se parte en varios.
- Diseño visual exacto del calendario y de las hojas, dentro de la paleta.
- Qué pasa con el modo demo (`isDemo`): mantenerlo andando o simplificarlo.
- Qué hacer con filas viejas en estado `cancelado` (si las hay) y con clientes duplicados por celular.
