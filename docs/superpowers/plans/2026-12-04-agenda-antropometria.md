# Agenda de antropometrías Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el turnero público por una agenda en `/admin/turnos` donde Rami genera horarios, anota pacientes y manda a mano un recordatorio por WhatsApp.

**Architecture:** Lógica pura y testeable en `lib/` (recordatorio, celular, agrupado de la agenda); acceso a datos en `lib/turnos.ts` con service role detrás de server actions con `getAdminActual()`; UI de cliente partida en componentes chicos bajo `app/admin/turnos/`. Una migración cierra el acceso público, borra lo del flujo público y agrega `recordatorio_enviado_en` y la función atómica `mover_turno_antropometria`.

**Tech Stack:** Next.js (versión del repo: leer `node_modules/next/dist/docs/` antes de tocar rutas/redirects/actions), React, Tailwind (tokens del repo), Supabase (service role), Vitest, PGlite para ensayar la migración.

**Spec:** `docs/superpowers/specs/2026-12-04-agenda-antropometria-design.md`

## Global Constraints

- Texto del recordatorio: exactamente el de la sección "Plantilla del recordatorio" del spec, con `{nombre}` = primer nombre, `{día}` = "Viernes 4", `{hora}` = "12:30".
- Celular guardado: 10 dígitos con característica, sin 0 ni 15. Link al chat: `https://wa.me/549{telefono}` (sin texto: el recordatorio se copia con un ícono y se pega).
- Fechas y "ya pasó" en hora de Argentina (`lib/fecha.ts`: `hoyArgentina`, `fechaISO`, `esTurnoFuturo`, `diaLargo`, `construirGrillaMes`).
- Toda action empieza con `if (!(await getAdminActual()))` y usa `supabaseAdmin`.
- Turnos pasados: sólo lectura (sin Anotar, Cancelar, Mover, Recordatorio, Quitar), **salvo Cobrado / Deshacer cobro**.
- Cobro: fila de `finanzas_ingresos_extra` con `concepto='antropometria'`, `cantidad=1`, `fecha` del turno, `admin_id` del admin actual, `turno_id` del turno.
- Mail y DNI opcionales; vacío se guarda como `null` (hay índice único sobre `dni`).
- UI: tokens y componentes existentes (`HojaInferior`, `useConfirm`, `EncabezadoAdmin`, `HelpButton`), mobile primero, dos columnas desde `lg`. Usar las skills impeccable / emil-design-eng para el pulido visual.
- `lib/version.ts` → `"2.55"`. Commits en `main` local; no pushear.
- La base del `.env.local` es la de producción: la migración se aplica con el MCP de Supabase (pide confirmación), migración primero, push después.

## Review Focus

1. Dos toques seguidos en "Anotar" sobre el mismo horario, o un horario que otro cambio ya ocupó: el segundo no pisa al primero y muestra "Ese horario ya está ocupado".
2. Celular pegado como "+54 9 3525 41-2345" o "03525 412345" queda `3525412345`; "15 412345" o "412345" da error y no se guarda.
3. Turno de hoy que ya pasó (ej. 09:00 cuando son las 10:00): no aparece en Próximos y en el día se ve sólo lectura; "Hoy/Mañana" según Argentina, no UTC.
4. Paciente nuevo sin DNI ni mail dos veces seguidas: no choca con el índice único (se guarda `null`, nunca `""`); DNI repetido da "Ya hay un cliente con ese DNI".
5. Mover o cambiar de paciente un turno con recordatorio marcado: la marca se borra. Cancelar un turno cobrado borra su ingreso; moverlo lleva el ingreso con la fecha nueva; dos toques en "Cobrado" no crean dos ingresos.

---

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `supabase/migrations/20261204120000_agenda_antropometria.sql` | Cierra acceso público, borra flujo público, agrega columna y función de mover |
| `supabase/tests/agenda_antropometria.mjs` + `.sql` | Ensayo en PGlite de la migración |
| `lib/celular.ts` (+ `.test.ts`) | Normalizar y validar el celular |
| `lib/recordatorio-antropometria.ts` (+ `.test.ts`) | Texto del recordatorio y link de WhatsApp |
| `lib/agenda-antropometria.ts` (+ `.test.ts`) | Horarios de un bloque, próximos agrupados por día, estado de cada día del calendario |
| `lib/turnos.ts` | Acceso a datos (sólo admin) |
| `app/admin/turnos/actions.ts` | Server actions |
| `app/admin/turnos/page.tsx` | Carga inicial |
| `app/admin/turnos/AgendaTurnos.tsx` | Raíz cliente: estado, día elegido, hojas abiertas |
| `app/admin/turnos/ProximosTurnos.tsx` | Lista agrupada por día |
| `app/admin/turnos/CalendarioTurnos.tsx` | Mes con marcas libre/parcial/completo |
| `app/admin/turnos/DetalleDia.tsx` | Horarios del día y sus acciones |
| `app/admin/turnos/HojaCargarHorarios.tsx` | Generar horarios con vista previa |
| `app/admin/turnos/HojaAnotarPaciente.tsx` | Buscar o crear paciente y asignarlo |
| `app/admin/turnos/BotonCopiarRecordatorio.tsx` | Ícono que copia el recordatorio y lo marca |
| `app/admin/turnos/HojaCobrar.tsx` | Monto sugerido editable → ingreso en Finanzas |
| `app/admin/turnos/HojaMoverTurno.tsx` | Elegir horario libre de destino |
| `app/admin/turnos/ClientesAntropometria.tsx` | Clientes: editar datos, mail opcional, descargar PDF |
| Borrar | `app/antropometria/`, `app/turnos/`, `app/api/cron/recordatorio-turnos/`, `lib/turno-sesion.ts`, `lib/validacion-turno.ts`, `app/admin/turnos/TurnosPanel.tsx` |

---

### Task 1: Migración y ensayo en PGlite

**Files:**
- Create: `supabase/migrations/20261204120000_agenda_antropometria.sql`
- Create: `supabase/tests/agenda_antropometria.mjs`, `supabase/tests/agenda_antropometria.sql`

**Interfaces:**
- Produces: columna `turnos_antropometria.recordatorio_enviado_en timestamptz null`; columna `finanzas_ingresos_extra.turno_id uuid null references turnos_antropometria(id) on delete set null` + índice único parcial `where turno_id is not null`; `antropometria_clientes.email` nullable; función `public.mover_turno_antropometria(p_origen uuid, p_destino uuid) returns boolean` (sólo `service_role`).

- [ ] **Step 1: Escribir el ensayo.** `agenda_antropometria.mjs` sigue el patrón de `supabase/tests/mensajes_editables.mjs`, pero como `esquema-produccion.sql` no trae estas tablas, arma el estado previo a mano en el `.mjs`: roles `anon`, `authenticated`, `service_role` (crear si no existen), `antropometria_clientes` (id, nombre, email NOT NULL, telefono NOT NULL, dni, created_at, índice único en dni), `turnos_antropometria` (id, fecha, hora, estado con su CHECK, created_at, cliente_id FK, UNIQUE(fecha,hora)), RLS activado, policy `"lectura publica solo disponibles"`, grants totales a anon/authenticated, `turno_accesos`, `rate_limits`, stubs de `reprogramar_turno(uuid,uuid,uuid)`, `validar_un_turno_futuro_por_cliente()` + trigger `trg_un_turno_futuro_por_cliente`, `limpiar_seguridad_turnos()`, y `finanzas_ingresos_extra` (id, admin_id uuid not null, concepto, descripcion, cantidad, monto int not null, fecha date not null, created_at). Aplica la migración dos veces y corre el `.sql` dentro de `begin … rollback`, esperando la fila `TODAS LAS PRUEBAS PASARON`.
  El `.sql` verifica, con `do $$ … raise exception … $$`:
  - insertar un cliente con `email` null funciona;
  - un cliente puede tener dos turnos futuros reservados (el trigger ya no existe);
  - `mover_turno_antropometria(origen reservado, destino disponible)` devuelve `true`, deja destino `reservado` con el mismo `cliente_id` y `recordatorio_enviado_en` null, y origen `disponible` con `cliente_id` null;
  - con destino ya `reservado` devuelve `false` y no cambia nada; con origen `disponible` devuelve `false`;
  - si el origen tiene un ingreso con `turno_id`, después de mover ese ingreso tiene `turno_id` = destino y `fecha` = fecha del destino;
  - un segundo ingreso con el mismo `turno_id` falla por el índice único;
  - `turno_accesos` y la policy pública ya no existen; `has_table_privilege('anon','public.turnos_antropometria','select')` es false;
  - `limpiar_seguridad_turnos()` sigue existiendo y corre.

- [ ] **Step 2: Correr y ver que falla.** `node supabase/tests/agenda_antropometria.mjs` → falla (no existe la migración).

- [ ] **Step 3: Escribir la migración** (idempotente, en `begin; … commit;`):
  - `alter table antropometria_clientes alter column email drop not null;` y `update … set email = null where email = ''`, ídem `dni`.
  - `add column if not exists recordatorio_enviado_en timestamptz`.
  - `finanzas_ingresos_extra add column if not exists turno_id …` + `create unique index if not exists finanzas_ingresos_extra_turno_id_key … where turno_id is not null`.
  - `drop trigger if exists trg_un_turno_futuro_por_cliente`, `drop function if exists validar_un_turno_futuro_por_cliente()`, `drop function if exists reprogramar_turno(uuid,uuid,uuid)`, `drop policy if exists "lectura publica solo disponibles"`, `drop table if exists turno_accesos`.
  - `limpiar_seguridad_turnos()` redefinida para borrar sólo `rate_limits` viejos (mismos grants).
  - `enable row level security` en ambas tablas; `revoke all … from anon, authenticated` en ambas.
  - `mover_turno_antropometria`: `language plpgsql`, `set search_path = ''`, `select … for update` sobre los dos ids; si origen no es `reservado` o destino no es `disponible` → `return false`; si no, update destino (`estado='reservado'`, `cliente_id` del origen, `recordatorio_enviado_en=null`) y origen (`estado='disponible'`, `cliente_id=null`, `recordatorio_enviado_en=null`); `update finanzas_ingresos_extra set turno_id = destino, fecha = fecha del destino where turno_id = origen`; `return true`. `revoke all … from public, anon, authenticated; grant execute … to service_role`.

- [ ] **Step 4: Correr y ver que pasa.** `node supabase/tests/agenda_antropometria.mjs` → `TODAS LAS PRUEBAS PASARON`.

- [ ] **Step 5: Aplicar en producción** con `mcp__supabase__apply_migration` (nombre `agenda_antropometria`, mismo SQL) y verificar con `execute_sql` que exista la columna y la función.

- [ ] **Step 6: Commit** `Migración: agenda de antropometrías sin flujo público`.

---

### Task 2: Celular

**Files:** Create `lib/celular.ts`, `lib/celular.test.ts`

**Interfaces:**
- Produces: `normalizarCelular(entrada: string): string | null` → 10 dígitos o `null`.

- [ ] **Step 1: Tests** (`describe("normalizarCelular")`):
  - `"3525 412345"` → `"3525412345"`; `"3525-41-2345"` → `"3525412345"`; `"(3525) 412345"` → `"3525412345"`;
  - `"+54 9 3525 41-2345"` → `"3525412345"`; `"5493525412345"` → `"3525412345"`; `"543525412345"` → `"3525412345"`; `"03525 412345"` → `"3525412345"`;
  - `"15 412345"` → `null`; `"412345"` → `null`; `""` → `null`; `"35254123456"` (11) → `null`.
- [ ] **Step 2:** `npx vitest run lib/celular.test.ts` → FAIL.
- [ ] **Step 3:** Implementar: sacar todo lo que no sea dígito; si empieza con `549` y quedan 13 → sacar 3; si empieza con `54` y quedan 12 → sacar 2; si empieza con `0` y quedan 11 → sacar 1; devolver si son 10 dígitos, si no `null`.
- [ ] **Step 4:** Tests en verde.
- [ ] **Step 5: Commit** `Normalizar el celular de los pacientes de antropometría`.

---

### Task 3: Texto del recordatorio

**Files:** Create `lib/recordatorio-antropometria.ts`, `lib/recordatorio-antropometria.test.ts`

**Interfaces:**
- Produces: `primerNombre(nombre: string): string`; `diaDelRecordatorio(fecha: string): string` ("2026-12-04" → "Viernes 4"); `armarRecordatorio(d: { nombre: string; fecha: string; hora: string }): string`; `linkChatWhatsapp(telefono: string): string`.

- [ ] **Step 1: Tests:**
  - `primerNombre("  Martín  Pérez ")` → `"Martín"`; `primerNombre("Martín")` → `"Martín"`.
  - `diaDelRecordatorio("2026-12-04")` → `"Viernes 4"`; `"2026-12-06"` → `"Domingo 6"`; `"2026-12-02"` → `"Miércoles 2"`.
  - `armarRecordatorio({ nombre: "Martín Pérez", fecha: "2026-12-04", hora: "12:30" })` es **exactamente** el bloque de la plantilla del spec con `Martín – Viernes 4 | 12:30 hs` en la primera línea (copiar el texto literal del spec al test, emojis incluidos, saltos `\n` como en el spec).
  - `linkChatWhatsapp("3525412345")` → `"https://wa.me/5493525412345"`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar. La plantilla como constante con `{nombre}`, `{dia}`, `{hora}`; día de la semana en español con mayúscula, parseando la fecha a mano (no `new Date("YYYY-MM-DD")`, que es UTC).
- [ ] **Step 4:** Verde.
- [ ] **Step 5: Commit** `Texto del recordatorio de antropometría y link de WhatsApp`.

---

### Task 4: Agenda (helpers puros)

**Files:** Create `lib/agenda-antropometria.ts`, `lib/agenda-antropometria.test.ts`

**Interfaces:**
- Consumes: tipo `Turno` de `lib/turnos.ts` (Task 5 le agrega `recordatorioEnviadoEn`; acá alcanza con `fecha`, `hora`, `estado`).
- Produces:
  - `horariosDelBloque(horaInicio: string, horaFin: string, duracionMin: number): string[]` (lógica sacada de `crearBloqueTurnos`, que pasa a usarla).
  - `type GrupoDia = { fecha: string; etiqueta: string; turnos: Turno[] }`; `agruparProximos(turnos: Turno[], ahora: { fecha: string; hora: string }): GrupoDia[]` → sólo `reservado` con `fecha+hora > ahora`, ordenados; etiqueta `"Hoy"`, `"Mañana"` o `diaLargo(fecha)`.
  - `type EstadoDia = "libre" | "parcial" | "completo"`; `resumenPorDia(turnos: Turno[]): Map<string, { libres: number; reservados: number; estado: EstadoDia }>`.
  - `esModificable(t: Pick<Turno,"fecha"|"hora">, ahora: { fecha: string; hora: string }): boolean`.
- [ ] **Step 1: Tests:**
  - `horariosDelBloque("12:00","15:00",30)` → `["12:00","12:30","13:00","13:30","14:00","14:30"]`; `("12:00","12:20",30)` → `[]`; `("14:00","15:00",45)` → `["14:00"]`.
  - `agruparProximos` con ahora `{fecha:"2026-12-04",hora:"10:00"}`: un reservado `04 09:00` queda afuera; `04 12:30` en grupo `"Hoy"`; `05 10:00` en `"Mañana"`; `09 11:00` en `"Miércoles 9 de diciembre"`; un `disponible` nunca aparece.
  - `resumenPorDia`: 3 libres → `libre`; 2 libres + 1 reservado → `parcial` con `reservados: 1`; sólo reservados → `completo`.
  - `esModificable({fecha:"2026-12-04",hora:"09:00"}, {fecha:"2026-12-04",hora:"10:00"})` → false; `…"10:30"` → true; fecha anterior → false.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** verde.
- [ ] **Step 5: Commit** `Agrupar y resumir la agenda de antropometrías`.

---

### Task 5: Datos (`lib/turnos.ts`) y actions

**Files:** Modify `lib/turnos.ts`, `app/admin/turnos/actions.ts`

**Interfaces:**
- Consumes: `normalizarCelular` (Task 2), `horariosDelBloque` (Task 4), `mover_turno_antropometria` (Task 1).
- Produces (en `lib/turnos.ts`, todas reciben `client: SupabaseClient`):
  - `Turno` suma `recordatorioEnviadoEn: string | null`; `ClienteAntropometria.email: string | null`.
  - `getTurnosPorRango(client, desde, hasta)` (ya existe, sumar la columna nueva), `getProximosReservados(client): Promise<Turno[]>` (desde hoy, `reservado`).
  - `crearTurnosParaDias(client, fechas, horaInicio, horaFin, duracionMin): Promise<number>` (ya existe).
  - `agregarHorario(client, fecha, hora): Promise<"ok" | "existe">`.
  - `quitarHorario(client, id): Promise<boolean>` (sólo si `disponible`); `eliminarTurnosDia` (ya existe).
  - `asignarTurno(client, turnoId, clienteId): Promise<boolean>` → update a `reservado` con `.eq("estado","disponible")`, `recordatorio_enviado_en: null`; `false` si no afectó filas.
  - `cambiarPaciente(client, turnoId, clienteId): Promise<boolean>` → sólo si `reservado`; limpia recordatorio.
  - `liberarTurno(client, id): Promise<boolean>` (sin `clienteIdEsperado`; limpia recordatorio).
  - `moverTurno(client, origenId, destinoId): Promise<boolean>` → `client.rpc("mover_turno_antropometria", { p_origen, p_destino })`.
  - `marcarRecordatorio(client, id, enviado: boolean): Promise<void>`.
  - `Turno` suma `cobro: { ingresoId: string; monto: number } | null` (embebido desde `finanzas_ingresos_extra` por `turno_id`).
  - `montoSugerido(client): Promise<number | null>` → último ingreso con `turno_id` no nulo; si no, último `concepto='antropometria'` → `Math.round(monto / cantidad)`; si no, `null`.
  - `cobrarTurno(client, { turnoId, monto, adminId }): Promise<{ ok: true } | { error: string }>` → turno tiene que estar `reservado`; inserta el ingreso (fecha = fecha del turno leída de la base); `23505` → `"Ese turno ya está cobrado."`. Validar monto con la misma regla que `validarIngresoExtra` (entero > 0).
  - `deshacerCobro(client, turnoId): Promise<boolean>` → borra el ingreso con ese `turno_id`.
  - `liberarTurno` además borra el ingreso del turno (antes de liberar).
  - `type DatosPaciente = { nombre: string; telefono: string; email: string | null; dni: string | null }`; `validarDatosPaciente(entrada: Record<string, unknown>): { ok: true; datos: DatosPaciente } | { ok: false; error: string }` (nombre ≥ 2 caracteres; celular con `normalizarCelular`, error `"Revisá el celular: 10 números con la característica, sin 0 ni 15."`; mail opcional con formato básico; vacíos → `null`).
  - `crearClienteAntropometria(client, datos): Promise<{ id: string } | { error: string }>` y `actualizarClienteAntropometria(client, id, datos)` → índice único de DNI (`23505`) → `"Ya hay un cliente con ese DNI."`.
  - `listarClientesAntropometria` (ya existe).
  - Borrar: `getTurnosDisponibles`, `buscarOCrearCliente`, `reservarTurno`, `obtenerTurnoDeCliente`, `TurnoPublico`, `reprogramarTurnoDemo`, el modo demo en memoria (`seedMock`, `mockTurnos`, `esperar`); sin `client` se devuelve `[]` / se tira `"Falta configurar Supabase."`.
- Actions en `actions.ts` (una por operación de arriba, con nombres `…Action`, chequeo de admin, `revalidatePath("/admin/turnos")` después de escribir). Las que asignan devuelven `{ ok: true } | { ok: false; error: string }`, con `"Ese horario ya está ocupado."` cuando la función devuelve `false`. Toda action que modifica un turno existente rechaza si no `esModificable` (leer fecha/hora de la base, no del navegador), **salvo** `cobrarTurnoAction` y `deshacerCobroAction`. `cobrarTurnoAction` toma `adminId` de `getAdminActual()`. Se mantienen las de resultados PDF; `enviarResultadoAntropometriaClienteAction` devuelve `"Ese cliente no tiene mail cargado."` si `email` es null.
- [ ] **Step 1: Test** `lib/turnos.test.ts` para `validarDatosPaciente`: `{nombre:"Martín", telefono:"+54 9 3525 41-2345", email:"", dni:""}` → ok con `telefono:"3525412345"`, `email:null`, `dni:null`; `{nombre:"M", …}` → error; celular `"412345"` → el error exacto de arriba; mail `"x@"` → error.
- [ ] **Step 2:** FAIL. **Step 3:** implementar todo lo de arriba. **Step 4:** `npx vitest run` y `npx tsc --noEmit` verdes (los errores de tipos en la UI vieja se resuelven en Task 6 y 7; si bloquean, hacer Task 5–7 antes de correr `tsc`).
- [ ] **Step 5: Commit** `Datos y acciones de la agenda de antropometrías`.

---

### Task 6: Borrar el turnero público

**Files:**
- Delete: `app/antropometria/`, `app/turnos/`, `app/api/cron/recordatorio-turnos/`, `lib/turno-sesion.ts`, `lib/validacion-turno.ts`.
- Modify: `vercel.json` (sacar el cron), `lib/resend.ts` (borrar `enviarConfirmacionTurno`, `enviarCancelacionTurno`, `enviarReprogramacionTurno`, `enviarCodigoTurno`, `enviarRecordatorioTurno` y sus plantillas; queda `enviarResultadoAntropometria`; si `fechaLegible` ya no se usa, sacar el import), `components/BackButton.tsx` (entradas `/turnos`, `/turnos/mi-turno`, `/antropometria`), `next.config.ts` (`redirects`: `/antropometria`, `/turnos`, `/turnos/:path*` → `/`, `permanent: false`), `app/page.tsx` (comentario de la línea 22), `app/privacidad/page.tsx` y `app/terminos/page.tsx` (sacar reserva/cancelación online y recordatorios automáticos; la sección 4 de términos pasa a "Turnos de antropometría: los coordina el profesor por mensaje privado; para cambiar o cancelar, avisale por el mismo medio."), `middleware`/`proxy` si menciona estas rutas, `app/admin/page.tsx` (atajo "Cargar turnos" → "Turnos de antropometría"; la tarjeta "Próximos turnos" usa `getProximosReservados`).
- [ ] **Step 1:** `grep -rn "turnos/\|/antropometria\|turno-sesion\|validacion-turno\|RecordatorioTurno\|CodigoTurno" app lib components` sólo devuelve lo de `/admin/turnos` y `lib/antropometria`.
- [ ] **Step 2:** `npx tsc --noEmit`, `npx vitest run`, `npm run lint` sin errores nuevos.
- [ ] **Step 3: Commit** `Sacar el turnero público y los mails automáticos de turnos`.

---

### Task 7: Pantalla `/admin/turnos`

**Files:** los de `app/admin/turnos/` de la tabla; borrar `TurnosPanel.tsx`.

**Interfaces:**
- Consumes: actions de Task 5, helpers de Tasks 3 y 4, `HojaInferior`, `useConfirm`, `EncabezadoAdmin`, `construirGrillaMes`, `diaLargo`, `ahoraArgentina`.
- `page.tsx` carga en paralelo: próximos reservados, turnos del mes actual (`rangoMes`), clientes. `AgendaTurnos` recibe eso y pide otro mes con `getTurnosPorRangoAction` al cambiar de mes.

Leer antes la skill **impeccable** (y emil-design-eng para movimiento) y aplicar su criterio a: jerarquía (Próximos es lo primero que se lee), contraste, áreas táctiles ≥ 44 px, estados vacíos y de carga, feedback al guardar.

- [ ] **Step 1: Próximos turnos.** Grupos de `agruparProximos`. Cada fila: hora grande, nombre, celular; chip "Recordatorio enviado" (tilde) o "Falta recordatorio" (resaltado); ícono **copiar** (`BotonCopiarRecordatorio`) e ícono de WhatsApp (chat); chip "Cobrado $40.000" o botón "Cobrado"; menú o botones secundarios Cambiar paciente / Mover / Cancelar. Vacío: "No hay turnos anotados" + botón "Cargar horarios".
- [ ] **Step 2: Calendario.** Grilla de `construirGrillaMes` (lunes primero), flechas de mes y "Hoy". Marca por día según `resumenPorDia`: libre (contorno), parcial (relleno parcial + número de reservados), completo (relleno). Hoy destacado; día elegido marcado. Tocar un día lo abre en el detalle.
- [ ] **Step 3: Detalle del día.** Título `diaLargo(fecha)`. Horarios en orden. Libre modificable: "Anotar paciente" + quitar. Reservado modificable: nombre, celular, estado del recordatorio, Recordatorio / Cambiar / Mover / Cancelar (con `useConfirm`). No modificable: sólo lectura, con el texto "Ya pasó", pero con Cobrado / Deshacer cobro. Cancelar un turno cobrado: la confirmación dice "También se borra el cobro de ${monto} en Finanzas." Abajo: "Agregar horario" (input hora) y "Quitar libres del día". Día sin horarios: "No hay horarios este día" + "Cargar horarios" con ese día preseleccionado.
- [ ] **Step 4: Hoja Cargar horarios.** Minicalendario multiselección (días pasados deshabilitados), desde/hasta/duración (15, 20, 30, 45, 60), vista previa de `horariosDelBloque` ("Se van a crear 6 horarios por día: 12:00 · 12:30 · …"), botón "Crear horarios". Resultado: "Se crearon N horarios" o "Ya existían todos".
- [ ] **Step 5: Hoja Anotar paciente.** Arriba el horario elegido. Buscador sobre los clientes (nombre o celular, sin tildes ni mayúsculas). Si el cliente tiene otro turno futuro, aviso "Ya tiene turno el {diaLargo} a las {hora}" que no bloquea. "Paciente nuevo": nombre, celular (con el ejemplo "3525 412345"), y plegado "Mail y DNI (opcional)". Al guardar: toast "Anotado" y en la fila nueva ya está el ícono de copiar. Usada también para "Cambiar paciente".
- [ ] **Step 6: Recordatorio y cobro.** `BotonCopiarRecordatorio`: ícono (lucide `Copy`, `aria-label="Copiar recordatorio para {nombre}"`) → `navigator.clipboard.writeText(armarRecordatorio(...))`, aviso "Mensaje copiado para {primerNombre}", y `marcarRecordatorioAction(id, true)`; si el portapapeles falla, aviso de error y no marca. El chip "Recordatorio enviado" deja desmarcar. `HojaCobrar`: título "Cobrar turno de {nombre}", input numérico con `montoSugerido` (se lee al abrir), botón "Registrar cobro" → `cobrarTurnoAction`; al terminar, la fila muestra "Cobrado $X" con "Deshacer" (con `useConfirm`).
- [ ] **Step 7: Hoja Mover.** Lista de horarios libres futuros agrupados por día (cargar con `getTurnosPorRangoAction` de hoy a +60 días); tocar uno llama `moverTurnoAction`; si no hay: "No hay horarios libres. Cargá horarios primero."
- [ ] **Step 8: Clientes.** `ClientesAntropometria`: mail opcional; "Editar" abre una hoja con el mismo formulario de paciente; "Enviar por mail" deshabilitado con "Sin mail cargado" si `email` es null; "Descargar PDF" (link firmado, como `lib/antropometria.ts` hace para alumnos: agregar `urlResultadoAntropometria(id)` si hace falta).
- [ ] **Step 9: HelpButton** con pasos nuevos: cargar horarios → tocar un horario libre y anotar al paciente → ícono de copiar y pegar en WhatsApp → después del turno, "Cobrado" (queda en Finanzas; no cargar el total del día a mano).
- [ ] **Step 10:** `npx tsc --noEmit`, `npx vitest run`, `npm run lint` sin errores nuevos.
- [ ] **Step 11: Commit** `Versión 2.55: agenda de antropometrías para Rami con recordatorio por WhatsApp` (incluye `lib/version.ts` → `"2.55"`).

---

### Task 8: Probar en el navegador

- [ ] **Step 1:** `next dev` en el puerto 3100 (el 3000 es otro proyecto), entrar al admin.
- [ ] **Step 2:** Con datos de prueba en un día futuro lejano (que no choque con los 2 horarios libres reales del 5/12): crear horarios con vista previa, anotar un paciente nuevo "Prueba Agenda" con celular `3525 000000`, copiar recordatorio (pegar y ver el texto exacto; queda marcado), Cobrado con el monto sugerido (aparece en `/admin/finanzas`), Mover (la marca se borra y el ingreso cambia de fecha), Cancelar (se borra el ingreso), Quitar libres del día. Mobile (390 px) y escritorio.
- [ ] **Step 3:** `/antropometria` y `/turnos/mi-turno` redirigen a `/`.
- [ ] **Step 4:** Borrar de la base el cliente, los horarios y cualquier ingreso de prueba.
- [ ] **Step 5:** Actualizar la memoria del proyecto (estado, sin push).
