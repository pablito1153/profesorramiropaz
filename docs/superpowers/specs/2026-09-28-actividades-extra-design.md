# Actividades extra del alumno — diseño

Fecha: 2026-09-28 · Rama: `actividades-extra` (desde `nutricion`)

## Objetivo

Que el alumno registre la actividad física que hace por fuera de las rutinas de Rami (pádel, rugby, correr…) y que Rami la vea en la ficha del alumno, para tener una idea más completa de la carga semanal. Por ahora sólo se guarda y se muestra; nada de algoritmos de carga, calorías ni recomendaciones.

## Decisiones tomadas con el usuario

- **Acceso admin:** igual que el resto de entrenamiento: cualquier admin ve las actividades de cualquier alumno (hoy los 3 admins ven todas las rutinas y sesiones; `owner_admin_id` sólo se usa en Finanzas). Ningún admin crea, edita ni borra.
- **Rutina sin duración:** las sesiones no guardan duración, así que la rutina aparece como "Rutina completada" con el nombre del día, sin tiempo. No se toca el registro de entrenamientos.
- **Entrada:** el botón "+ Registrar actividad" vive en Historial y hay un atajo en la pantalla de Entrenamiento que abre la misma hoja.

## Lo que ya existe y se reutiliza

- Sesión de Supabase por cookies; `alumno_id` = `auth.uid()`. `getAlumnoActual()` inventa un alumno para usuarios sin fila (admins), así que las acciones verifican la fila real (patrón `alumnoHabilitado()` de `app/entrenamientos/historial/actions.ts`).
- RLS de datos del alumno con `(select auth.uid()) = alumno_id` (`sesiones`, `progreso_fotos`). El panel admin lee con la service role (`supabaseAdmin`) después de `getAdminActual()`.
- `components/HojaInferior.tsx` (bottom sheet), `components/useConfirm.tsx`, `components/CaraRpe.tsx`, `estiloGradienteTarjeta` + `RGB_CELESTE`, pastillas estilo selector de mes del calendario, `lib/fecha.ts` (`hoyArgentina`, `fechaISO`, `fechaISODesdeTimestamp`, `inicioDeDiaArgentinaISO`).
- Historial (`app/entrenamientos/historial/page.tsx`) es una columna de tarjetas; el calendario (`CalendarioActividad`) es un heatmap de 3 meses que marca días con sesión.
- La ficha del alumno en el admin (`app/admin/entrenamientos/alumnos/[id]/`) es una grilla de tarjetas (Récords, Perfil, Antropometría, Fotos).

## Modelo de datos

Migración `supabase/migrations/20260928120000_crear_actividades_extra.sql`:

```sql
create table public.actividades_extra (
  id               uuid primary key default gen_random_uuid(),
  alumno_id        uuid not null references public.alumnos(id) on delete cascade,
  fecha            date not null,
  tipo             text not null check (tipo ~ '^[a-z][a-z0-9-]{0,39}$'),
  nombre           text check (nombre is null or length(btrim(nombre)) between 1 and 60),
  duracion_minutos smallint not null check (duracion_minutos between 1 and 1440),
  intensidad       smallint not null check (intensidad between 1 and 4),
  notas            text check (notas is null or length(notas) <= 280),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint actividades_extra_otro_con_nombre check (tipo <> 'otro' or nombre is not null)
);
create index actividades_extra_alumno_fecha_idx on public.actividades_extra (alumno_id, fecha desc);
```

- **`tipo` es un código, no un enum de la base.** El catálogo (etiqueta e ícono) vive en `lib/actividades-extra.ts`; sumar una actividad es agregar una entrada ahí. Un código que el catálogo no conozca se muestra con su nombre guardado o como "Actividad".
- **`intensidad` numérica 1–4** (suave, moderada, alta, muy alta): percepción del alumno, ordinal, lista para multiplicar por minutos si más adelante se calcula carga.
- **Fecha no futura:** se valida en la app y en la RLS de insert/update contra la fecha de hoy en Argentina (`(now() at time zone 'America/Argentina/Buenos_Aires')::date`). No va en un CHECK porque depende de `now()`.

## Seguridad (RLS)

`enable row level security`, `revoke all ... from anon`, y cuatro políticas `to authenticated`, todas con `(select auth.uid()) = alumno_id` y alumno activo (helper `public.nutricion_es_alumno_activo()`, que ya existe; es `security invoker` y funciona porque el alumno puede leer su propia fila de `alumnos`):

- `select`: el alumno lee lo suyo.
- `insert` / `update`: además `fecha <= hoy Argentina` en el `with check`.
- `delete`: el alumno borra lo suyo.

Sin políticas para admins: el panel lee con la service role tras `getAdminActual()`, como sesiones y rutinas. Las acciones del alumno escriben con **su** cliente (`createClient()` de `lib/supabase/server.ts`), no con la service role, así la base valida el dueño; `alumno_id` sale de la sesión, nunca del formulario.

## Lógica pura (con tests)

`lib/actividades-extra.ts`:
- `TIPOS_ACTIVIDAD`: catálogo ordenado (`rugby`, `padel`, `futbol`, `running`, `ciclismo`, `natacion`, `caminata`, `gimnasio`, `otro`) con etiqueta e ícono.
- `INTENSIDADES`: 1–4 con etiqueta y el valor de `CaraRpe` a mostrar (2, 5, 7, 9).
- `DURACIONES_RAPIDAS`: 30, 45, 60, 90, 120.
- `leerActividadFormulario(formData, hoyISO)` → `{ ok: true, datos } | { ok: false, error }`: valida tipo (formato), nombre obligatorio con "otro" (y descartado si no), duración 1–1440, intensidad 1–4, fecha `YYYY-MM-DD` real, no futura y de hasta un año atrás, notas ≤ 280 (vacías → null).
- `formatearDuracion(minutos)`: "45 min", "1 h", "1 h 30 min".
- `nombreActividad(tipo, nombre)`: etiqueta del catálogo o el nombre de "otro".

`lib/resumen-semanal.ts`:
- `inicioDeSemana(fechaISO)`: lunes de esa semana.
- `resumenSemana({ fechasSesiones, actividades }, hoyISO)`: `{ desde, hasta, entrenamientos, actividades, minutosActividad }` para la semana de lunes a domingo que contiene hoy.
- `mezclarPorDia(sesiones, actividades)`: lista de días (más reciente primero) con sus rutinas y actividades mezcladas, para "Actividad reciente".

## Servidor

`lib/actividades-extra-server.ts` (`server-only`):
- `listarActividadesAlumno(desdeISO)`: con el cliente del alumno (RLS).
- `listarActividadesParaProfe(alumnoId, desdeISO)`: con `supabaseAdmin`.
- `listarSesionesRecientes(alumnoId, desdeISO, cliente)`: `sesiones` con `created_at` y el nombre del día (`entrenamiento_dias`), para la lista mezclada y el resumen.

`app/entrenamientos/historial/actividades-actions.ts` (`"use server"`): `guardarActividadAction(formData)` (crea o, con `id`, edita) y `borrarActividadAction(id)`. Verifican alumno real y activo, validan con `leerActividadFormulario`, escriben con el cliente del alumno, `revalidatePath` de Historial, Entrenamiento y la ficha admin. Devuelven `{ ok: true } | { ok: false, error }`.

## Interfaz

**Hoja "Registrar actividad"** (`components/actividades/HojaActividad.tsx`, cliente, sobre `HojaInferior`):
- Actividad: grilla de pastillas con ícono; "Otro" despliega un campo de nombre.
- Fecha: "Hoy" (default) · "Ayer" · "Otra fecha" (input `date` con `max` = hoy).
- Duración: pastillas 30 min · 45 min · 1 h (default) · 1 h 30 · 2 h · "Otra" (horas + minutos).
- Intensidad: 4 botones con carita (default moderada).
- Notas: textarea opcional, colapsada detrás de "Agregar una nota".
- Guardar (y, al editar, Borrar con confirmación). Errores en línea.

**Historial**:
- Tarjeta **"Esta semana"** arriba: entrenamientos completados · actividades extra · tiempo de actividad extra, y el botón **+ Registrar actividad**.
- Tarjeta **"Actividad reciente"** (últimos 30 días, sólo días con algo): por día, "Rutina completada" (ícono de pesa, rojo, "Semana 3 · Día 2") y las actividades extra (acento ámbar, etiqueta "Actividad extra", duración e intensidad, nota si hay). Tocar una actividad extra abre la hoja para editarla.
- Calendario: puntito ámbar en los días con actividad extra (además del verde de "entrenaste").

**Entrenamiento**: un botón chico "+ Registrar actividad extra" que abre la misma hoja.

**Admin**: tarjeta **"Actividad extra"** en la grilla de la ficha: resumen de esta semana y lista de los últimos 30 días con "Declarada por el alumno". Sólo lectura.

## Fuera de alcance

Duración de las rutinas, carga semanal, gráficos, calorías, recomendaciones, notificaciones al profe, edición desde el admin.

## Pruebas

- Unit: `leerActividadFormulario` (casos válidos e inválidos), `formatearDuracion`, `nombreActividad`, `inicioDeSemana`, `resumenSemana`, `mezclarPorDia`.
- Typecheck, lint y la suite completa.
- Navegador con "Alumno de Prueba": registrar, editar y borrar una actividad; ver Historial, el atajo en Entrenamiento y la tarjeta del admin; celular y compu. Las pruebas de escritura usan sólo esa cuenta de prueba y se limpian al final.

## Orden de deploy

Migración primero (aplicada en la base real vía MCP y versionada en el repo), código después. Sin push hasta que el usuario lo pida.
