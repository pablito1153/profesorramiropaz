# Tanda: mensaje de período, períodos archivados y mejoras del editor

Fecha: 2026-08-03

Seis cambios pedidos como un bloque. La app ya está en producción con alumnos
usándola, así que la restricción que atraviesa todo el diseño es que ni Rami ni
los alumnos sientan la transición: **toda migración es aditiva y con `default`**,
de modo que el código viejo sigue andando contra la base nueva, y el orden de
despliegue es siempre **migración primero, push después**.

## 1. Mensaje del período

El período no se modela como objeto: el mensaje es un campo más que Rami guarda
junto con las fechas.

- Migración: `alumnos.mensaje_periodo text` (nullable).
- Admin: textarea dentro del bloque "Período de acceso" de `InfoPersonal`,
  persistida por `actualizarPeriodoAction` (mismo formulario, mismo botón).
- Alumno: recuadro arriba de todo en `EntrenamientoDashboard`, sólo si hay
  mensaje. Es colapsable y el estado cerrado se recuerda en `localStorage`
  guardando el texto ocultado: si Rami cambia el mensaje, el texto guardado deja
  de coincidir y el recuadro vuelve a aparecer abierto. No hace falta ninguna
  columna extra para eso.

## 2. Crear ejercicio desde el constructor

- Botón en la cabecera de la Biblioteca (`CajonEjercicios`) que abre
  `ModalNuevoEjercicio`: nombre, categoría (select con las categorías
  existentes) y link de YouTube opcional — los mismos campos que la planilla de
  ejercicios.
- Server action nueva en `app/admin/entrenamientos/actions.ts` que reusa
  `crearEjercicio`/`agregarMediaYoutube` de `lib/ejercicios-admin.ts` y
  **devuelve el `Ejercicio` creado** (id, nombre, categoría, favorito, media).
  La acción existente de la planilla no cambia: devuelve sólo `{ ok }` y hay
  código que depende de eso.
- `EditorBloques` pasa a tener estado local del catálogo (sembrado con el prop,
  mismo patrón que `plantillas` en `ConstructorRutina`): el ejercicio creado
  aparece en el cajón sin recargar y además se agrega al final del día que se
  está editando.
- Nombre duplicado: la tabla `ejercicios` tiene `nombre` único, así que el error
  se traduce a un mensaje claro en el modal y no se crea nada.

## 3. Minutos o segundos en ejercicios por tiempo

Se guarda la unidad elegida (no se normaliza a segundos).

- Migración: `unidad_tiempo text not null default 'segundos'` con check
  `('segundos','minutos')` en las cuatro tablas que ya tienen `tipo_medida`:
  `rutina_ejercicios`, `plantilla_ejercicios`, `plantilla_dia_ejercicios` y
  `sesion_ejercicios`. Todo lo que existe hoy queda en segundos, o sea idéntico
  a como se ve ahora.
- El valor numérico sigue viviendo en `repeticiones` (mismo formato y mismo
  check): la unidad sólo dice cómo interpretarlo y mostrarlo.
- `lib/repeticiones.ts` gana `UnidadTiempo` y su sufijo: `sufijoMedida` devuelve
  `"min"` o `"s"` según la unidad.
- Admin: selector min/seg visible sólo cuando el ejercicio es por tiempo, en
  `ModalRepeticiones` (tarjeta) y en `ModalEditarSeriesDia` (tabla del día).
- Alumno: la columna de carga se titula "Min" o "Seg" y el objetivo se muestra
  con la unidad correcta. `sesion_ejercicios.unidad_tiempo` se copia al guardar
  la sesión, igual que `por_lado`/`tipo_medida`/`sin_peso`, para que el
  historial no dependa de que la rutina siga existiendo.

## 4. Repeticiones al fallo

Marca de ejercicio entero, no por serie.

- Migración: `al_fallo boolean not null default false` en las mismas cuatro
  tablas.
- Admin: cuarto toggle junto a "Por lado / Por tiempo / Sin peso" y una columna
  más en el editor de series del día. Es excluyente con "Por tiempo": prender
  uno apaga el otro.
- Objetivo mostrado: "4 series al fallo" (el detalle por serie se ignora en la
  vista, pero se conserva guardado por si se apaga el toggle).
- Alumno: la casilla de repeticiones arranca **vacía** en vez de prellenada con
  el objetivo, y carga lo que efectivamente hizo. El historial marca esas
  sesiones como al fallo.

## 5. Días de semanas pasadas y futuras desbloqueados

- `guardarSesionAction` deja de exigir que el día pertenezca a la semana activa.
  Se mantienen: pertenencia del día al alumno y período de acceso vigente — este
  último lo aplica la política RLS de `entrenamiento_dias`, no el código, así
  que no hay forma de abrirlo por accidente desde el cliente.
- Un día ya completado sigue sin poder rehacerse (insert único por `dia_id`);
  para eso está "reabrir día" del admin.
- UI del alumno: se van los candados por semana y los carteles "Todavía no llegó
  esta semana" y "No se llegó a completar". `EstadoSemana` sobrevive sólo para
  señalar cuál es la semana en curso, ya no para bloquear.

## 6. Períodos archivados y vaciar rutinas

### Modelo

- Tabla nueva `periodos_archivados`: `id`, `alumno_id`, `numero`, `inicio`,
  `fin`, `cantidad_semanas`, `mensaje`, `archivado_en`. RLS: el alumno lee los
  propios; el admin entra por service role.
- `entrenamiento_dias.periodo_archivado_id`, nullable con `on delete cascade`.
  **`null` = período actual**, así la migración no mueve una sola fila: todo lo
  que existe hoy queda como período actual.
- La unicidad de `(alumno_id, numero_semana, numero_dia)` pasa a ser un par de
  índices **parciales** (uno para el período actual, otro por período
  archivado): el número de semana se repite entre períodos, pero dentro de cada
  uno tiene que seguir siendo único.
- **`entrenamiento_semanas` no se toca**: sus filas son sólo números y al
  archivar se borran; las semanas de un período archivado se derivan de sus
  días. Esto no es un detalle estético — `crearDia` hace un `upsert` con
  `onConflict: "alumno_id,numero_semana"`, y Postgres sólo acepta como árbitro
  de un `ON CONFLICT` un índice único **no parcial** con exactamente esas
  columnas. Cambiar esa constraint rompería el código que hoy está en
  producción apenas se aplica la migración, antes de cualquier deploy.
- `alumnos.periodo_inicio/periodo_fin/cantidad_semanas/mensaje_periodo` siguen
  siendo la única fuente de verdad del período **vigente** (la política RLS y el
  cron de vencimiento dependen de ellas y no se tocan). La tabla nueva guarda
  sólo los períodos ya cerrados.

### Crear nuevo período

Acción de admin que, en orden: inserta el archivo con los datos del período
vigente y `numero = max(numero)+1`; marca con ese id todos los días que hoy
tienen `null`; borra las filas de `entrenamiento_semanas` del alumno; actualiza
el alumno con la fecha de inicio y cantidad de semanas nuevas (y limpia el
mensaje); y crea las semanas nuevas vacías. Si el alumno no tiene período ni
días cargados, no archiva nada: sólo define el período.

### Ver períodos anteriores

- **Rami**: selector de período en la ficha del alumno. Al elegir uno archivado,
  el selector de semana/día y la vista pasan a sólo lectura reusando `ControlDia`
  (lo que el alumno registró); el modo edición queda deshabilitado.
- **Alumno**: sección "Períodos anteriores" en `/entrenamientos/historial`, una
  entrada plegable por período con sus semanas y días y lo que registró en cada
  uno. Las sesiones no dependen del archivado, así que el calendario y el
  historial por ejercicio siguen exactamente igual que hoy.

### Vaciar rutinas del período

Botón "Vaciar rutinas del período" en la ficha del alumno, con confirmación.
Borra los `rutina_bloques` (y en cascada sus `rutina_ejercicios`) de los días
**pendientes** del período vigente. Semanas, días y sesiones registradas quedan
intactas: el período queda creado y en blanco, listo para volver a cargar. Es la
salida rápida para cuando Rami le cargó la rutina equivocada a un alumno.

Dos exclusiones deliberadas:

- **No borra días**: la FK `sesiones.dia_id` es `on delete cascade`, así que
  borrar un día se llevaría puesto el historial de entrenamientos de ese día sin
  avisar.
- **No toca los días ya completados**: el RPC `guardar_rutina_dia` rechaza
  escribir sobre un día que ya tiene sesión, así que vaciarlos los dejaría sin
  plan y sin manera de volver a cargarlo (para eso está "reabrir día").

## Consultas a ajustar

Todo lo que hoy lee el plan vigente tiene que filtrar `periodo_archivado_id is
null`:

- `lib/rutinas.ts`: `getPlanAlumno` (días; los bloques se filtran por los días
  que quedaron).
- `lib/rutina-admin.ts`: `listarSemanasAlumno`, `listarDiasAlumno`, `crearSemana`
  (el `max(numero_semana)`), `crearDia`, `eliminarSemana`, `obtenerRutinaAlumno`
  y `obtenerSesionesAlumno`.

## Orden de despliegue

1. Aplicar las migraciones en la base de producción (aditivas, con default: el
   código viejo sigue funcionando).
2. Recién después, subir el código.
