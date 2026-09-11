# Finanzas para el profesor

**Fecha:** 2026-09-10
**Componente:** nuevo — `app/admin/finanzas/`, `lib/finanzas.ts`, tablas `finanzas_mensualidades` y `finanzas_ingresos_extra`

## Problema

El profesor (admin) no tiene ningún registro de sus ingresos: mensualidades,
antropometrías, ingresos extra. Todo vive en su cabeza o fuera de la app. Quiere
un módulo simple que le muestre, mes a mes, cuánto entró y de dónde, reutilizando
el flujo de períodos de entrenamiento que ya existe en vez de duplicarlo.

## Contexto relevante del sistema actual

- **Los tres admins (`admins`) no están aislados entre sí.** Todas las acciones
  del panel (`app/admin/entrenamientos/alumnos/actions.ts`, `lib/periodos.ts`,
  `lib/rutina-admin.ts`, etc.) usan `supabaseAdmin` (service role, que **ignora
  RLS**) y solo verifican `getAdminActual() !== null` — es decir, "¿sos algún
  admin?", nunca "¿es tuyo?". Cualquiera de los tres ve y edita todos los
  alumnos y períodos por igual. Esto es intencional y no cambia para el resto
  de la app; Finanzas es el primer módulo con datos privados por admin.
- **`admins.id` es literalmente el `auth.uid()`** del usuario de Supabase Auth
  (`lib/admin-auth.ts`: `crearAdmin` usa el `id` que devuelve
  `supabaseAdmin.auth.admin.createUser`/`updateUserById` como PK de `admins`).
  No hay tabla intermedia. La policy ya existente `admin lee su propio perfil`
  (`auth.uid() = id`) lo confirma.
- **El período de entrenamiento vigente vive en `alumnos`**
  (`periodo_inicio`, `periodo_fin`, `cantidad_semanas`, `mensaje_periodo`), no
  en una tabla de períodos. Cuando se cierra (`crearNuevoPeriodo` en
  `lib/periodos.ts`), esas columnas se copian a una fila nueva de
  `periodos_archivados` y luego se sobrescriben con el período nuevo. Editar el
  período vigente sin cerrarlo (`actualizarPeriodoAction`) solo actualiza esas
  mismas columnas de `alumnos`, sin tocar `periodos_archivados`.
- **`alumnos`** tiene `activo` (boolean, alta/baja de cuenta) y `es_prueba`
  (boolean, cuentas internas del equipo que las estadísticas ya excluyen — ver
  memoria `project_cuentas_de_prueba`).
- Las antropometrías tienen dos tablas propias (`turnos_antropometria`,
  `antropometria_resultados`) que **no se tocan**: Finanzas solo necesita un
  resumen económico agregado del día, no el detalle por turno.
- No existe ningún concepto de "pago" o "monto" en el esquema actual.

## Alcance

Dentro:
- Registro de monto + estado de pago por mensualidad, enganchado al flujo de
  crear/editar período.
- Registro rápido de ingresos por antropometrías (agregado del día) y otros
  ingresos.
- Resumen mensual con navegación a meses anteriores.
- Listado de estado de pagos del mes con cambio rápido de estado.
- Aislamiento estricto de estos datos por admin (ni RLS ni código dejan que un
  admin vea los registros financieros de otro).

Fuera (YAGNI explícito):
- Contabilidad completa (facturación, impuestos, egresos/gastos).
- Gráficos — solo números.
- Registrar el precio de cada antropometría individual.
- Tocar `turnos_antropometria`, `antropometria_resultados` o la lógica de
  períodos de entrenamiento existente más allá de lo descripto acá.
- Historial financiero retroactivo a antes de que exista este módulo (meses
  pasados sin datos cargados muestran 0, no se reconstruyen).

## Esquema de base de datos (aditivo)

Todo vía migraciones nuevas de Supabase (`mcp__supabase__apply_migration`), sin
tocar tablas existentes.

### `finanzas_mensualidades`

La mensualidad de un alumno para un período, privada por admin.

```sql
create table finanzas_mensualidades (
  id             uuid primary key default gen_random_uuid(),
  admin_id       uuid not null references admins(id) on delete cascade,
  alumno_id      uuid not null references alumnos(id) on delete cascade,
  periodo_inicio date not null,
  monto          integer,
  estado_pago    text not null default 'pendiente'
                 check (estado_pago in ('pendiente', 'pagado')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (admin_id, alumno_id, periodo_inicio)
);

alter table finanzas_mensualidades enable row level security;

create policy "admin gestiona sus propias mensualidades"
  on finanzas_mensualidades
  for all
  using (auth.uid() = admin_id)
  with check (auth.uid() = admin_id);
```

- `monto` nulo = todavía no se cargó el importe (se muestra vacío en la UI, no
  "$0").
- `periodo_inicio` es una copia de `alumnos.periodo_inicio` en el momento de
  crear/editar el período — no una referencia viva. Esto es deliberado: cuando
  el período se archiva, la fila de `alumnos` cambia pero esta fila de Finanzas
  queda fija con la fecha que le correspondía, funcionando como historial sin
  necesidad de tocarla ni de vincularla a `periodos_archivados`.
- La unicidad es por `(admin_id, alumno_id, periodo_inicio)`: nunca hay dos
  mensualidades para el mismo alumno+período+admin. Editar vuelve a hacer
  `upsert` sobre la misma fila (ver "Sincronización con períodos").

### `finanzas_ingresos_extra`

Ingresos que no son mensualidad: antropometrías del día (agregado) y otros.

```sql
create table finanzas_ingresos_extra (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references admins(id) on delete cascade,
  concepto    text not null check (concepto in ('antropometria', 'otro')),
  descripcion text,
  cantidad    integer,
  monto       integer not null,
  fecha       date not null,
  created_at  timestamptz not null default now(),
  constraint descripcion_requerida_si_otro
    check (concepto <> 'otro' or (descripcion is not null and descripcion <> ''))
);

alter table finanzas_ingresos_extra enable row level security;

create policy "admin gestiona sus propios ingresos extra"
  on finanzas_ingresos_extra
  for all
  using (auth.uid() = admin_id)
  with check (auth.uid() = admin_id);
```

- `cantidad` solo tiene sentido con `concepto = 'antropometria'` (cantidad de
  antropometrías realizadas ese día); queda `null` para `'otro'`.
- `descripcion` es obligatoria solo para `'otro'` (constraint a nivel de base,
  reforzada en el formulario).

Ninguna de las dos tablas tiene policy de "admin ve todo". El aislamiento por
RLS es la segunda barrera; la primera y principal es el código (ver siguiente
sección).

## Aislamiento por admin: RLS + código

Como el resto del panel usa `supabaseAdmin` (service role, bypassea RLS), la
RLS de arriba **no alcanza sola**. Todas las funciones de `lib/finanzas.ts`
reciben el `adminId` desde `getAdminActual()` (nunca desde el `FormData` ni
desde ningún parámetro que el cliente controle) y lo usan explícitamente en
cada `select`/`insert`/`update`:

```ts
const admin = await getAdminActual();
if (!admin) return { error: "No autorizado." };

await supabaseAdmin
  .from("finanzas_mensualidades")
  .select(...)
  .eq("admin_id", admin.id)
  ...
```

Ningún server action de Finanzas acepta `adminId`/`userId` como campo de
formulario. Esto es el mismo patrón de `getAdminActual()` que ya usa el resto
del panel, pero además filtrando por dueño en cada query — algo que hoy el
panel no hace en ningún otro módulo.

## Alumnos regulares

Se reutiliza exactamente la definición que ya existe en la app, sin crear una
segunda: `alumnos.activo = true AND alumnos.es_prueba = false AND
alumnos.periodo_inicio is not null`. No depende del admin (los alumnos son
compartidos por todos los admins, como hoy).

## Mensualidades: sincronización con períodos

Se extienden dos funciones existentes en `lib/periodos.ts` /
`app/admin/entrenamientos/alumnos/actions.ts`, agregando el `upsert` de
Finanzas al final de cada una (sin cambiar su comportamiento actual si la
operación de período falla antes de llegar ahí):

- **`crearNuevoPeriodoAction`** (cierra el período vigente, arranca uno nuevo):
  el formulario suma dos campos opcionales, `montoMensualidad` y
  `estadoPago` (`pendiente` por defecto). Tras crear el período nuevo, se hace
  `upsert` en `finanzas_mensualidades` con `admin_id` del admin logueado,
  `alumno_id`, `periodo_inicio` = el inicio nuevo, `monto` y `estado_pago` del
  formulario.
- **`actualizarPeriodoAction`** (edita fecha/semanas del período vigente sin
  archivar): si el `periodo_inicio` cambia, se actualiza (no se duplica) la
  fila existente de `finanzas_mensualidades` de ese admin+alumno moviéndola al
  nuevo `periodo_inicio` (conserva `monto`/`estado_pago` si no se tocan en este
  formulario). Si `periodo_inicio` se borra (el período se limpia por completo,
  caso ya soportado hoy), la fila de Finanzas correspondiente se borra también
  — sin período no hay mensualidad que rastrear.

  **Invariante:** esta actualización solo puede alcanzar la fila cuyo
  `periodo_inicio` coincide con el `periodo_inicio` *vigente* de `alumnos`
  (el que trae el formulario antes de guardar el cambio). Una vez que
  `crearNuevoPeriodoAction` archiva un período, `alumnos.periodo_inicio` pasa a
  apuntar al período nuevo — la fila vieja de `finanzas_mensualidades` (con el
  `periodo_inicio` archivado) deja de ser alcanzable por este mecanismo y queda
  congelada como historial. Ninguna función de Finanzas debe buscar o modificar
  una fila por otro criterio que no sea "el `periodo_inicio` actual de
  `alumnos`" — así se evita tocar mensualidades ya cerradas por accidente.

**Estado de pagos** (pantalla de Finanzas) es la otra vía de escritura/lectura:
lista a todos los alumnos regulares (definición de arriba) cuyo
`periodo_inicio` cae en el mes seleccionado, cruzando con
`finanzas_mensualidades` del admin logueado. Si un alumno regular todavía no
tiene fila ahí (período asignado antes de que existiera Finanzas, o el admin
nunca completó el monto desde el período), se le muestra monto vacío / estado
"pendiente" y al primer cambio se crea la fila (`upsert`, mismo mecanismo). El
botón de pagado/pendiente en esa lista actualiza directamente `estado_pago` de
la fila correspondiente.

## Ingresos por antropometrías y otros

Pantalla **Finanzas → Registrar ingreso**, con selector de concepto:

- **Antropometrías**: cantidad (entero > 0) + monto total + fecha → insert en
  `finanzas_ingresos_extra` con `concepto = 'antropometria'`.
- **Otro**: descripción (texto libre) + monto + fecha → insert con
  `concepto = 'otro'`.

No se toca `turnos_antropometria` ni `antropometria_resultados`. Cada envío es
un registro nuevo (no hay edición ni "un ingreso por día" forzado): si el
profesor carga antropometrías dos veces el mismo día, se suman dos filas y el
resumen las suma a ambas — no hay necesidad de upsert acá porque no hay una
clave natural de unicidad como en mensualidades.

## Resumen mensual

`lib/finanzas.ts` expone `obtenerResumenFinanciero(adminId, año, mes)`, usada
tanto por la pantalla principal (mes actual por defecto) como por la
navegación a meses anteriores. Calcula, siempre filtrado por `admin_id`:

- **Mensualidades**: `sum(monto)` de `finanzas_mensualidades` donde
  `estado_pago = 'pagado'` y `periodo_inicio` cae en el mes. (Los `pendiente`
  no suman a ingresos, tal como pide el spec original.)
- **Antropometrías** ($ y cantidad): `sum(monto)` / `sum(cantidad)` de
  `finanzas_ingresos_extra` donde `concepto = 'antropometria'` y `fecha` cae en
  el mes.
- **Otros ingresos**: `sum(monto)` de `finanzas_ingresos_extra` donde
  `concepto = 'otro'` y `fecha` cae en el mes.
- **Ingresos totales**: suma de los tres anteriores.
- **Alumnos regulares**: cantidad de alumnos regulares (definición de arriba)
  con `periodo_inicio` en el mes.
- **Pagos / Pendientes**: de ese mismo conjunto, cuántos tienen
  `estado_pago = 'pagado'` / `'pendiente'` (contando como "pendiente" también
  a los que todavía no tienen fila en `finanzas_mensualidades`).

Sin gráficos: solo las cifras, en tarjetas, como en el ejemplo del pedido
original.

## UI / navegación

- Nueva tarjeta en `app/admin/page.tsx`, mismo patrón visual que
  "Estadísticas" (ícono `DollarSign` de `lucide-react`, borde
  `border-surface-high`, texto `text-blue-light`), enlazando a
  `/admin/finanzas`.
- `app/admin/finanzas/page.tsx`: resumen mensual del mes actual + selector
  `‹ Mes Año ›` para navegar (reutiliza `obtenerResumenFinanciero`), como
  primera pantalla al entrar (spec original, punto 7).
- `app/admin/finanzas/pagos/` (o sección en la misma página): tabla de estado
  de pagos del mes seleccionado, con botón rápido pagado/pendiente por fila.
- `app/admin/finanzas/registrar/` (o modal): formulario "Registrar ingreso"
  con el selector Antropometrías / Otro.
- Mismos tokens de diseño ya usados en el resto del panel admin
  (`bg-surface-high`, `text-blue-light`, `font-display`, etc.) — sin
  componentes ni paleta nuevos.

## Manejo de errores

Sigue el patrón ya establecido en `actions.ts` del panel: cada server action
devuelve `{ ok: true } | { ok: false, error: string }`, sin excepciones sin
capturar hacia el cliente. Casos a cubrir:
- Sin sesión de admin → `"No autorizado."` (igual que hoy).
- Monto negativo o no numérico → error de validación antes de tocar la base.
- `concepto = 'otro'` sin descripción → error de validación (además de la
  constraint de base, que es la red de seguridad final).
- Falla de Supabase en cualquier insert/update → mensaje genérico, sin filtrar
  detalles internos (igual que el resto del panel).

## Testing

- **Unitarios** (`vitest`, mismo patrón que el resto del repo) para
  `lib/finanzas.ts`: cálculo del resumen mensual (mensualidades solo
  `pagado`, antropometrías/otros por fecha, alumnos regulares/pagos/pendientes
  con y sin fila de mensualidad existente).
- **Aislamiento por admin**: test que crea registros para dos `admin_id`
  distintos y verifica que `obtenerResumenFinanciero`/los listados de un admin
  nunca incluyen filas del otro, y que las funciones de escritura rechazan (o
  ignoran) un `adminId` que no sea el de `getAdminActual()`.
- **Sincronización de período**: test de que crear/editar un período hace el
  upsert correcto en `finanzas_mensualidades` (sin duplicar filas ante ediciones
  repetidas del mismo período).

## Migraciones

Por la memoria del proyecto (`project_migraciones_supabase`): las migraciones
no se versionan en el repo. Se aplican directo contra la base local con
`mcp__supabase__apply_migration` durante la implementación, sin tocar
`SUPABASE_SETUP.md` (ya desactualizado, según la misma memoria).
