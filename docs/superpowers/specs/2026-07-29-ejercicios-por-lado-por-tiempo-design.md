# Ejercicios "por lado" y "por tiempo"

## Contexto y motivación

Hoy todo ejercicio de una rutina se define solo con `series` + `repeticiones` (texto: "10" uniforme o "8-8-6-4" variable por serie), interpretado siempre como repeticiones bilaterales. El profe (Rami) necesita dos variantes adicionales, combinables entre sí:

- **Por lado**: ejercicios unilaterales (ej. sentadilla pistol a una pierna) donde el número cargado es el objetivo *por lado*, y el alumno lo hace de los dos lados.
- **Por tiempo**: ejercicios que se miden en segundos sostenidos en vez de repeticiones (ej. plancha).

Confirmado con el usuario:
- El ajuste se hace **por uso en la rutina** (al agregar el ejercicio a un día/bloque/plantilla), no como propiedad fija del ejercicio en el catálogo. El mismo ejercicio del catálogo puede ser bilateral en una rutina y unilateral en otra.
- El alumno sigue cargando **un solo número por serie** (igual que hoy); si hubo una dificultad puntual de un lado, lo anota en el campo de comentario del ejercicio que ya existe. No se agregan inputs nuevos de carga.
- "Por lado" y "por tiempo" son **flags independientes y combinables** (ej. plancha lateral: por lado y por tiempo a la vez).
- El ajuste también debe estar disponible en las plantillas (de bloque y de día), para que se conserve al reusarlas.

## Modelo de datos

Dos columnas nuevas, en los cuatro lugares donde hoy vive `series`/`repeticiones` en el árbol rutina/plantillas, más `sesion_ejercicios`:

```sql
alter table rutina_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

alter table plantilla_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

alter table plantilla_dia_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));

alter table sesion_ejercicios
  add column por_lado boolean not null default false,
  add column tipo_medida text not null default 'repeticiones'
    check (tipo_medida in ('repeticiones', 'tiempo'));
```

La columna `repeticiones` (texto, formato `^[0-9]+(-[0-9]+)*$`) **no cambia de forma** en ninguna tabla: para `tipo_medida = 'tiempo'` los mismos números pasan a interpretarse como segundos. Mismo criterio para `sesion_series.repeticiones` (smallint): sigue guardando un número, que representa reps o segundos según el `tipo_medida` de su `sesion_ejercicio`. Ninguna de las dos tablas de series cambia de esquema.

### Por qué `sesion_ejercicios` se denormaliza (no se lee en vivo de `rutina_ejercicios`)

`sesion_ejercicios.rutina_ejercicio_id` es nullable y pasa a `NULL` (`ON DELETE SET NULL`) cuando esa fila de `rutina_ejercicios` se borra — y se borra seguido, porque cada semana/día se re-arma por diferencia (`guardar_rutina_dia`). Si `por_lado`/`tipo_medida` solo vivieran en `rutina_ejercicios`, el historial de una semana vieja perdería esa info en cuanto el profe reemplace ese ejercicio en la rutina actual, y una serie que en su momento fueron segundos se mostraría como si fueran repeticiones.

Por eso `sesion_ejercicios` guarda su propia copia de ambos flags, escrita una sola vez al momento de guardar el entrenamiento (`guardarSesionAction`), a partir de lo que el alumno tenía planificado en ese momento — igual criterio que ya se usa hoy para `ejercicios.nombre` (se resuelve por join, pero el `ejercicio_id` en sí queda fijo en la fila).

### RPC `guardar_rutina_dia`

Se actualiza para leer `porLado`/`tipoMedida` de cada elemento del JSON de ejercicios (`p_bloques`), guardarlos en el insert/update de `rutina_ejercicios`, y devolverlos en el JSON de respuesta (mismo patrón que `series`/`repeticiones` ya siguen ahí). No se agrega validación cruzada nueva: cualquier combinación de los dos booleans es válida.

## Flujo del profe (admin)

- **Constructor de rutina** (`TarjetaEjercicio.tsx` → `ModalRepeticiones`): se agregan dos toggles, **"Por lado"** y **"Por tiempo"**, junto a los inputs de series/repeticiones existentes. La insignia colapsada de la tarjeta (`BadgeRepeticiones` y la versión "flotante" durante el arrastre) refleja el formato resultante (ver sección siguiente).
- **Plantillas de bloque** (`GestionPlantillas.tsx`) y **plantillas de día** (`GestionPlantillasDia.tsx`): mismos dos toggles en sus formularios de alta y edición de ejercicio.
- **Aplicar plantilla al borrador** (`ConstructorRutina.tsx`, `aplicarPlantilla`/`aplicarPlantillaDia`): los flags de cada ejercicio de la plantilla viajan tal cual al borrador nuevo.
- **Guardar bloque/día como plantilla** (`BotonGuardarPlantilla`, `BotonGuardarDiaComoPlantilla`): los flags del borrador viajan a la plantilla nueva.
- **Duplicar día**, **Control de día**: sin cambios de flujo — los flags viajan solos porque son parte de la misma fila/JSON que `series`/`repeticiones`.

## Formato de visualización

Extiende `formatearRepeticiones` (`lib/repeticiones.ts`) para recibir los dos flags y componer el sufijo/unidad:

| Caso | Formato (series x reps) | Formato (una serie suelta) |
|---|---|---|
| Normal | `4x10` | `10` |
| Por lado | `4x10x2` | `10x2` |
| Por tiempo | `4x30s` | `30s` |
| Por lado + por tiempo | `4x30sx2` | `30sx2` |

Se usa en los mismos lugares donde hoy se llama `formatearRepeticiones`: insignia del constructor admin, listado de plantillas, línea "Objetivo" del alumno (`RegistrarEntrenamiento.tsx`) y vista de solo lectura (`PlanSoloLectura.tsx`, incluyendo el registro ya cargado: `{peso}kg × {repeticiones}` pasa a `{peso}kg × {repeticiones}s` cuando corresponde).

La columna "una serie suelta" de la tabla se usa puntualmente en `ModalRepeticiones` (edición admin serie por serie): hoy cada fila es "Serie N" + un input numérico editable, sin ninguna otra anotación. Se le agrega al lado del input un sufijo de solo lectura (`x2`, `s`, o `sx2` según los flags activos) para que el profe vea la unidad/multiplicador mientras edita, sin que eso toque el valor numérico que se guarda.

Cuando `tipo_medida = 'tiempo'`, además cambia el rotulado de la tabla de carga del alumno: la columna/aria-label "Reps" pasa a "Seg" (`RegistrarEntrenamiento.tsx`). El input sigue siendo un `<input type="number">` sin cambios de validación — solo cambia la etiqueta.

"Por lado" no agrega ni duplica inputs de carga: el alumno sigue viendo y llenando un único campo de reps/segundos por serie, con el objetivo mostrado en formato `Nx2` como referencia.

## Flujo de guardado (alumno)

`RegistrarEntrenamiento.tsx` ya manda un campo oculto `ejercicio-<rutinaEjercicioId>` por ejercicio con su `ejercicioId`. Se agregan dos más, mismo patrón: `porLado-<rutinaEjercicioId>` (`"1"`/`"0"`) y `tipoMedida-<rutinaEjercicioId>` (`"repeticiones"`/`"tiempo"`), tomados del plan (`ej.porLado`, `ej.tipoMedida`).

`guardarSesionAction` (`app/entrenamientos/actions.ts`) los parsea junto con los campos existentes y los incluye en el insert de `sesion_ejercicios`.

## Tipos e interfaces afectadas

Se agrega `porLado: boolean` y `tipoMedida: "repeticiones" | "tiempo"` a:

- `EjercicioPlanificado`, `EjercicioRegistrado` (`lib/rutinas.ts`)
- `Ejercicio` (admin, `lib/rutina-admin.ts`)
- `EjercicioPlantilla` (`lib/plantillas-admin.ts`), `EjercicioPlantillaDia` (`lib/plantillas-dia-admin.ts`)
- `EjercicioBorrador` (`app/admin/entrenamientos/constructor/tipos.ts`), incluyendo `serializarBorrador`

Las funciones de lectura correspondientes (`obtenerRutinaAlumno`, `getPlanAlumno`, `obtenerSesionesAlumno`, `getHistorialEjercicios`, `listarPlantillas`, `listarPlantillasDia`, etc.) se actualizan para seleccionar y mapear las dos columnas nuevas.

## Fuera de alcance

- No se toca `lib/estadisticas.ts`: los conteos que usa (cantidad de sesiones, ranking, ejercicios más usados) no dependen de la unidad de medida.
- No hay migración de datos existentes más allá de los `default` de las columnas nuevas (`por_lado = false`, `tipo_medida = 'repeticiones'`), que preservan el comportamiento actual para las 145 filas de `rutina_ejercicios` y demás filas ya existentes.
- No se agrega un tercer flag ni una unidad configurable más allá de "repeticiones"/"tiempo" (ej. no se contempla "distancia" en este alcance).
