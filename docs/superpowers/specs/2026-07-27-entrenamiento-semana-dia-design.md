# Rediseño: entrenamiento por semana/día en vez de fecha fija

## Contexto y motivación

Hoy el plan de entrenamiento de cada alumno se organiza por **fecha calendario**: `rutina_bloques.fecha` y `sesiones.fecha` (unique por `alumno_id + fecha`). El alumno solo puede editar/registrar el entrenamiento de **hoy**; cualquier otro día es de solo lectura. Guardar una sesión exige carga completa y válida (todo-o-nada), pero **no bloquea** — el alumno puede seguir "Actualizar entrenamiento" indefinidamente sobre el día de hoy.

El profe (Rami) quiere organizar los planes por **semana + día de entrenamiento** (1 a 5 días por semana, variable semana a semana), sin atarlos a una fecha calendario específica. El alumno debe poder ver y completar los días de la semana en cualquier orden (ej. hacer el día 3 antes que el día 2 si un día no le sirve — ej. tiene partido de fútbol). Una vez que un día queda **terminado, no se puede volver a tocar** (ni el alumno ni, salvo reapertura explícita, el profe).

Confirmado con el usuario:
- Un plan es propio de cada alumno (no hay plantillas compartidas de plan completo).
- Todas las semanas del plan están visibles/navegables desde el inicio, sin gating secuencial.
- La cantidad de días por semana es variable semana a semana (no fija para todo el plan), rango 1 a 5.
- El cierre de un día lo dispara el botón explícito "Terminar entrenamiento" (no automático).
- La referencia de "última carga" por ejercicio sigue siendo por ejercicio específico, sin importar el día/semana.
- Los 3 alumnos, 43 bloques y 2 sesiones existentes en Supabase son datos de prueba: no hace falta migrarlos, se resetean.
- El heatmap de actividad y la racha se mantienen, usando la fecha real de cuándo se completó cada día (no la posición semana/día).
- Un día puede tener un nombre opcional (ej. "Piernas"); por defecto se muestra "Día N".
- El cierre de un día aplica también al profe (no puede editar un día ya completado), pero el profe tiene una acción explícita de "reabrir día".

## Modelo de datos

### Tabla nueva: `entrenamiento_dias`

```sql
create table entrenamiento_dias (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references alumnos(id),
  numero_semana smallint not null check (numero_semana >= 1),
  numero_dia smallint not null check (numero_dia between 1 and 5),
  nombre text,
  created_at timestamptz not null default now(),
  unique (alumno_id, numero_semana, numero_dia)
);
```

- `numero_semana` es secuencial por alumno: el profe solo puede agregar la "siguiente" semana (`max(numero_semana) + 1`), no elegir un número arbitrario ni dejar huecos.
- `numero_dia` es secuencial dentro de la semana (1, 2, 3...), tope 5, mismo criterio de "siempre el siguiente número libre".
- `nombre` es opcional; UI muestra `nombre ?? "Día " + numero_dia`.

### Cambios en tablas existentes

- **`rutina_bloques`**: quitar columna `fecha`; agregar `dia_id uuid not null references entrenamiento_dias(id)`.
- **`rutina_ejercicios`**: tiene una columna `fecha` propia además de `bloque_id`, aparentemente redundante (el bloque ya tiene la fecha/día). Antes de tocarla, la fase de implementación debe confirmar en el código (`lib/rutina-admin.ts` y cualquier query que filtre por `rutina_ejercicios.fecha`) si algo depende de ese valor. Si es vestigial, se elimina; si se usa, se reemplaza también por `dia_id` derivado del bloque.
- **`sesiones`**: quitar columna `fecha`; agregar `dia_id uuid not null unique references entrenamiento_dias(id)` (unique alcanza solo con `dia_id` porque un `dia_id` ya pertenece a un único alumno).
- **`sesion_ejercicios`**, **`sesion_series`**: sin cambios de esquema.

### Semántica de bloqueo (sin columna de estado nueva)

Un `entrenamiento_dias` está **completado/bloqueado** si y solo si existe una fila en `sesiones` con ese `dia_id`. No se agrega un campo `estado`/`completado_en`: se reusa la fila de `sesiones`, cuya creación ya exige hoy carga completa y válida (todo-o-nada). El único cambio de comportamiento es que, una vez creada esa fila, **ya no se permite volver a guardar sobre ese día** (hoy sí se permite, sobreescribiendo `sesion_ejercicios`/`sesion_series`).

`sesiones.created_at` pasa a ser la fecha real de "cuándo se completó", usada por el heatmap y la racha — ya cumple ese rol hoy porque la fila se crea una sola vez.

`created_at` es `timestamptz` (no `date`), así que cualquier agrupación por día calendario (heatmap, racha) debe convertirlo a hora Argentina (GMT-3) antes de extraer la fecha, igual que ya hace `lib/fecha.ts` (`hoyArgentina()`) para "hoy" — no asumir la fecha en UTC directamente, para no reintroducir el bug de timezone ya corregido en el commit `47e66e3`.

### Datos existentes

Los datos actuales (`rutina_bloques`, `rutina_ejercicios`, `sesiones`, `sesion_ejercicios`, `sesion_series`) son de prueba, confirmados por el usuario. Se truncan/borran antes de aplicar el nuevo esquema. No se toca `plantillas`, `plantilla_ejercicios`, `plantillas_dia`, `plantilla_dia_bloques`, `plantilla_dia_ejercicios`, `alumnos`, `alumno_perfiles`, `ejercicios`, `ejercicio_media`, `admins`, ni las tablas de antropometría/turnos (vertical completamente separada).

`alumnos.periodo_inicio`/`periodo_fin` (ventana de acceso a la app) no cambia: sigue siendo un control de acceso por fecha real, ortogonal a la estructura semana/día.

## Flujo del profe (admin)

- **Navegación**: el selector actual `SelectorSemana` + `<input type="date">` (en `AlumnoDetalle.tsx`) se reemplaza por una navegación Semana → Día: lista de semanas del alumno (con acción "+ Agregar semana" que crea la siguiente), y dentro de cada semana, lista de sus días (con acción "+ Agregar día", deshabilitada al llegar a 5).
- **Constructor de rutina** (`ConstructorRutina.tsx`): arma bloques/ejercicios de un `dia_id` en vez de una fecha. El profe puede poner/editar el nombre opcional del día.
- **Aplicar plantilla de día**: crea un `entrenamiento_dias` nuevo (semana elegida, siguiente número de día libre) y copia los bloques de la plantilla, igual que hoy pero apuntando a `dia_id`.
- **Duplicar día**: el profe elige un día origen y uno o más destinos (semana + "siguiente día libre" de esa semana). A diferencia de hoy (que podía sobreescribir el contenido de una fecha destino existente), duplicar **siempre crea un día nuevo** — nunca sobreescribe un día existente, completado o no. Esto elimina la necesidad de manejar el caso "duplicar hacia un día ya completado".
- **Reabrir día**: acción nueva, solo visible en días completados, con confirmación explícita en la UI (es irreversible: borra el registro de lo cargado). Ejecuta `delete from sesiones where dia_id = ...` (cascada borra `sesion_ejercicios`/`sesion_series`). El día vuelve a estar disponible para que el alumno lo complete de nuevo.
- **Control de día** (`ControlDia.tsx`, vista de solo lectura de lo que cargó el alumno): sin cambios funcionales, ahora busca por `dia_id`.

## Flujo del alumno

- `EntrenamientoDashboard.tsx` deja de mostrar una tira de 7 días de la semana calendario y pasa a mostrar la **lista de semanas del plan**, cada una con sus N días. Todas visibles/navegables desde el inicio.
- Estado por día, derivado (no hay campo persistido): **completado** (existe `sesiones` para ese `dia_id` → renderiza `PlanSoloLectura`) o **pendiente** (editable vía `RegistrarEntrenamiento.tsx`, sin importar semana/posición).
- Se elimina el concepto de "solo se edita HOY": cualquier día pendiente es editable en cualquier momento, en cualquier orden. El alumno puede completar el día 3 sin haber tocado el día 1 o 2 de esa semana.
- El botón de guardado se renombra a **"Terminar entrenamiento"**. Ya no existe el flujo "Actualizar entrenamiento": el primer guardado válido cierra el día. Enforcement server-side en `app/entrenamientos/actions.ts`: si ya existe una fila `sesiones` para el `dia_id` recibido, la escritura se rechaza con error (no solo se oculta el botón en la UI).
- Referencia de "última carga" por ejercicio (mostrada en `RegistrarEntrenamiento.tsx`): sigue buscando la sesión más reciente (por `sesiones.created_at`/`sesion_series`) de ese `ejercicio_id` específico, sin filtrar por día/semana — comportamiento ya vigente hoy, no cambia.
- Historial (`CalendarioActividad.tsx`, heatmap 3 meses) y racha: mismos componentes; la fuente de fecha pasa de `sesiones.fecha` a `sesiones.created_at`.

## Manejo de errores

- **Doble guardado sobre día completado**: rechazado server-side en el action de guardar sesión del alumno y en el de guardar rutina del admin (`guardar_rutina_dia` / su reemplazo), verificando existencia previa de `sesiones` para el `dia_id`. Responder con un error claro ("Este día ya fue completado") en vez de fallar silenciosamente o pisar datos.
- **Tope de 5 días por semana**: enforced por check constraint en DB (`numero_dia between 1 and 5`) + validación en la acción de agregar día en el admin (deshabilitar el botón/UI al llegar a 5).
- **Reapertura de día**: al ser destructiva (borra la carga real del alumno), requiere confirmación explícita en la UI antes de ejecutar.
- **Duplicar/aplicar plantilla**: al crear siempre un día nuevo (nunca sobreescribir), no hay caso de conflicto con un día ya completado que resolver.

## Testing

- Guardar un día → segundo intento de guardar el mismo `dia_id` es rechazado.
- Reabrir un día completado → vuelve a estar disponible y el guardado siguiente funciona normalmente.
- Alumno completa el día 3 de una semana sin haber tocado los días 1 y 2 → ambos siguen disponibles y editables.
- Tope de 5 días por semana respetado tanto en DB (constraint) como en UI del admin.
- Duplicar un día crea una fila nueva sin afectar al día origen ni a ningún día existente en el destino.
- Heatmap y racha siguen reflejando actividad pasada tras el cambio de esquema (usando `created_at`).
- Alta de semana/día siempre usa el siguiente número secuencial disponible (no permite huecos ni duplicados) — cubierto por el `unique (alumno_id, numero_semana, numero_dia)`.

## Fuera de alcance

- No se migran datos históricos (confirmado: son de prueba).
- No se cambia el control de acceso por `periodo_inicio`/`periodo_fin`.
- No se toca la vertical de turnos de antropometría (`turnos_antropometria`, `antropometria_clientes`, `antropometria_resultados`).
- No se investiga en esta fase si `rutina_ejercicios.fecha` es vestigial o se usa — queda como primer paso de la fase de implementación.
