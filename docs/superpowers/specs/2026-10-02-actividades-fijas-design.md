# Actividades fijas — diseño

Fecha: 2026-10-02 · Rama: `actividades-fijas` (desde `origin/main`)

## Objetivo

Que el alumno cargue una sola vez lo que hace todas las semanas por fuera de
las rutinas ("rugby martes y jueves, 2 h") y que se anote solo como actividad
extra cada uno de esos días, a medida que llegan. Se extiende
[actividades extra](2026-09-28-actividades-extra-design.md); en la interfaz se
dice "actividad fija" / "todas las semanas", nunca "rutina" (esa palabra es la
rutina del profe).

## Decisiones tomadas con el usuario

- **Se anota sola y listo.** Si un día no fue, la borra; lo borrado no vuelve.
  Sin "pendiente de confirmar" ni pausa.
- **Desde el principio del día.** El martes a la mañana ya figura el rugby del
  martes.
- **Sin cron: se completa cuando alguien mira.** Leer las actividades de un
  alumno (Historial o la ficha del profe) anota primero los días que faltan.

## Datos

Migración `supabase/migrations/20261002120000_crear_actividades_fijas.sql`
(aplicada en producción el 2026-10-02):

- Tabla `actividades_fijas`: `tipo`, `nombre`, `dias_semana smallint[]`
  (`isodow`, 1 = lunes … 7 = domingo), `duracion_minutos`, `intensidad`,
  `anotada_hasta date` (último día ya revisado; arranca en ayer). Sin notas.
- `actividades_extra.actividad_fija_id` (null = cargada a mano; `on delete set
  null`) + índice único `(actividad_fija_id, fecha)`.
- Función `anotar_actividades_fijas(alumno)`, `security definer`, sólo para la
  service role: bloquea las fijas del alumno con días pendientes, inserta un
  día por cada fecha entre `anotada_hasta + 1` y hoy (Argentina) que caiga en
  `dias_semana` y mueve `anotada_hasta` a hoy. Alumno inactivo: no anota pero
  avanza (al reactivarlo no aparecen semanas del período inactivo).
- RLS de `actividades_fijas` igual que `actividades_extra` (alumno activo
  dueño; el profe lee con la service role).
- Permisos por columna: el alumno no puede escribir `anotada_hasta` ni
  `actividad_fija_id`. En `actividades_extra` quedaron permitidas exactamente
  las columnas que usan las acciones de la app.

## Reglas

- Crear una fija un martes con el martes elegido anota ese martes. Nunca días
  anteriores a la creación.
- Borrar un día lo elimina para siempre (ya quedó atrás de `anotada_hasta`).
- Editar un día toca sólo esa fila.
- Editar la fija vale desde mañana: lo ya anotado, incluido hoy, no cambia.
- "Dejar de repetir" borra la fija; lo anotado queda en el historial.
- Días distintos con duraciones distintas = dos actividades fijas.

## Interfaz

- **Hoja de registro:** al cargar algo nuevo de hoy aparece el interruptor
  "Se repite cada semana". Prendido, "Cuándo" se cambia por los días (L M X J
  V S D, hoy elegido por defecto) y se esconden las notas. Desde un día pasado
  del calendario no se ofrece.
- **Historial · Esta semana:** debajo de "Registrar actividad", la lista
  "Todas las semanas" (ej. "Rugby · Martes y jueves · 2 h"); tocar una abre la
  hoja para editarla o dejar de repetirla.
- **Días anotados solos:** la hoja del día los marca con "Todas las semanas"
  y la edición avisa "Se anotó sola…".
- **Admin:** la tarjeta "Actividad extra" de la ficha lista las fijas y marca
  con el ícono de repetir los días anotados solos.

## Pruebas

- Unit: `leerActividadFijaFormulario`, `describirDias`, `diaDeLaSemana`.
- SQL en producción dentro de una transacción que se deshace sola: días
  correctos, borrado que no vuelve, alumno inactivo, permisos.
- Navegador con "Alumno de Prueba" (celular): crear, completar semanas
  atrasadas, borrar un día, editar, dejar de repetir y la carga manual de
  siempre con los permisos nuevos. Todo lo cargado se borró al final.
