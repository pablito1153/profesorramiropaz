# Ejercicios "sin peso"

## Contexto y motivación

Hay ejercicios donde ni el kilaje ni el tiempo tienen sentido como métrica adicional — el profe dio el ejemplo de saltos: se cuentan reps, pero no hay una carga que registrar. Hoy la tabla de carga del alumno siempre pide un valor de "kg" por serie, sin forma de declarar que ese dato no aplica para un ejercicio puntual.

Esto es independiente de "por tiempo" (que ya resuelve el caso "no se cuenta en reps, se cuenta en segundos"): acá el eje es si hay o no un componente de **peso** que registrar, sin importar si el conteo principal es reps o segundos. Un ejercicio puede ser, por ejemplo, por tiempo Y sin peso a la vez (plancha lateral a peso corporal), o por lado Y sin peso (saltos a una pierna).

Confirmado con el usuario:
- Tercer flag independiente y combinable con "por lado"/"por tiempo": checkbox **"Sin peso"** en el mismo editor de series (destildado por defecto — todo ejercicio existente sigue pidiendo kilos como hoy).
- Cuando está marcado, las columnas de kilos ("Últ. vez" y "Hoy") **no desaparecen**: quedan visibles pero deshabilitadas/grisadas en la tabla de carga del alumno.

## Modelo de datos

Mismo patrón que `por_lado`/`tipo_medida` (ver spec `2026-07-29-ejercicios-por-lado-por-tiempo-design.md`): una columna nueva en los mismos cuatro lugares, más el RPC.

```sql
alter table rutina_ejercicios add column sin_peso boolean not null default false;
alter table plantilla_ejercicios add column sin_peso boolean not null default false;
alter table plantilla_dia_ejercicios add column sin_peso boolean not null default false;
alter table sesion_ejercicios add column sin_peso boolean not null default false;
```

`sesion_ejercicios.sin_peso` se denormaliza igual que `por_lado`/`tipo_medida`: copiado al momento de `guardarSesionAction`, no re-leído de `rutina_ejercicios` después (mismo motivo: esa fila puede desaparecer cuando el profe rearma la semana). `guardar_rutina_dia` lee/guarda/devuelve `sinPeso` (JSON) igual que ya hace con `porLado`/`tipoMedida`.

No hace falta tocar `sesion_series.peso` (numeric, ya acepta `0` — un input deshabilitado simplemente no viaja en el `FormData`, así que la serie se guarda con `peso: 0` sin ningún cambio en `guardarSesionAction`).

## Flujo del profe (admin)

Tercer checkbox **"Sin peso"** junto a "Por lado"/"Por tiempo" en:
- `ModalRepeticiones` (tarjeta de ejercicio del constructor)
- `ModalEditarSeriesDia` (editor masivo del día)
- `GestionPlantillas.tsx` (alta/edición de ejercicio de plantilla de bloque)

Se propaga por los mismos caminos que `porLado`/`tipoMedida` ya recorren: `EjercicioBorrador`, `serializarBorrador`/`bloquesDesdePlan`, `parsearBorrador`/`parsearEjerciciosPlantilla`, `aplicarPlantilla`/`aplicarPlantillaDia`, `BotonGuardarPlantilla`/`BotonGuardarDiaComoPlantilla`, `duplicarRutinaDia`.

## Flujo del alumno

`RegistrarEntrenamiento.tsx`: cuando `ej.sinPeso` es true, las celdas "Últ. vez" y el input "Hoy" se muestran **deshabilitadas y grisadas** (no se sacan del grid) — "Últ. vez" siempre muestra "—" (ignora cualquier peso anterior, para no mostrar un número perdido de cuando el ejercicio no era "sin peso"), y el input "Hoy" tiene `disabled`, `placeholder="—"` y estilo apagado. El alumno sigue completando la columna de reps/segundos con normalidad.

## Vistas de solo lectura

`PlanSoloLectura.tsx`, `ControlDia.tsx` y `historial/page.tsx` muestran hoy `{peso}kg × {repeticiones}`. Cuando el ejercicio es sin peso, ese "0kg ×" es ruido sin sentido — se omite el kilaje y sólo se muestra `{repeticiones}` (con el sufijo "s" si además es por tiempo), reordenando la jerarquía visual de la tarjeta de serie en `PlanSoloLectura.tsx` para que el número grande pase a ser las reps/segundos en vez del peso.

## Fuera de alcance

- No cambia el RPC de guardado más allá de agregar el campo (misma validación laxa que `porLado`/`tipoMedida`: cualquier combinación de los tres flags es válida).
- No agrega una cuarta métrica (distancia, etc.) — sigue siendo estrictamente el par reps/tiempo + el nuevo on/off de peso.
