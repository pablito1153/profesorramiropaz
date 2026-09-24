# Bloques AMRAP y EMOM

**Fecha:** 2026-09-24 · **Rama:** `bloques-cronometrados` (sale de `nutricion`)

## Qué resuelve

El profe puede mezclar, dentro de la planificación de siempre, bloques normales
(series, repeticiones, cargas), **AMRAP** (todas las rondas posibles en un
tiempo) y **EMOM** (un ejercicio por minuto, con un ciclo que se repite). El
alumno ejecuta los cronometrados en una pantalla propia, con reloj, y el
resultado queda en el historial de la misma sesión del día.

## Decisión central: la modalidad es un atributo del bloque

No hay un sistema paralelo. `rutina_bloques` gana:

| columna | uso |
|---|---|
| `modalidad` | `'normal'` (default) · `'amrap'` · `'emom'` |
| `duracion_segundos` | AMRAP: duración total (60 a 5400) |
| `vueltas` | EMOM: repeticiones del ciclo (1 a 60) |

Un check exige que cada modalidad use sólo su parámetro. Los ejercicios siguen
siendo `rutina_ejercicios` de la biblioteca: en un bloque cronometrado cada uno
es **una serie con un valor** (repeticiones o tiempo), sin "al fallo".

**EMOM — ciclo:** cada ejercicio es un minuto, en orden. Dos o más ejercicios en
el mismo minuto reusan `agrupado_con_anterior` (el flag de las biseries). La
duración no se guarda: sale de `minutos del ciclo × vueltas`, así el profe no
carga los 12 minutos a mano (ciclo de 3 × 4 vueltas = 12). En AMRAP no hay
agrupados.

Las mismas tres columnas se agregaron a `plantilla_dia_bloques` y `plantillas`
(plantilla de un bloque), para que aplicar una plantilla no convierta un AMRAP
en bloque normal.

## Compatibilidad

- Todo lo existente quedó en `'normal'` con parámetros en null: comportamiento
  idéntico. Migración aditiva (columnas con default; Postgres no reescribe).
- `guardar_rutina_dia`: si un bloque **existente** llega sin la clave
  `modalidad` (un cliente viejo, ej. el admin de producción antes del merge),
  conserva la del bloque en vez de pisarla. Probado contra la base en una
  transacción deshecha (guardado viejo, AMRAP, re-guardado viejo, duración
  inválida, EMOM).
- `parsearBorrador` acepta borradores sin modalidad (`normal`).

## Resultados: `sesion_bloques`

Cuelga de `sesiones` (no es un historial aparte) y guarda:

- `rutina_bloque_id` (FK `ON DELETE SET NULL`), `nombre`, `orden`.
- `modalidad`, `duracion_segundos` (total ejecutado), `vueltas`.
- `configuracion` (jsonb): **copia** de los ejercicios ejecutados (id, nombre,
  reps, tipo de medida, por lado y, en EMOM, el minuto). Mismo criterio que
  `sesion_ejercicios`, que copia `por_lado`/`tipo_medida`: el resultado se sigue
  entendiendo aunque el profe edite o borre el bloque original.
- `firma`: identifica "el mismo bloque" entre semanas (ver abajo).
- Resultado: AMRAP → `rondas` + `reps_extra`; EMOM → `minutos_completados`.
  Opcionales en ambos: `rpe`, `comentario`.

**Por qué minutos completados en EMOM:** es lo único que el alumno puede
registrar de forma confiable al terminar ("¿en cuántos minutos llegaste a hacer
todo lo que tocaba?"), precargado con los minutos transcurridos. No se inventan
tiempos por minuto ni reps por serie.

**Seguridad:** RLS igual a `sesion_ejercicios` (el alumno maneja lo que cuelga de
sus sesiones; el admin lee con la service role). La acción del alumno nunca toma
`alumno_id` del cliente; cada resultado tiene que ser de un bloque cronometrado
del día (leído de la base con RLS), y la duración, la copia y la firma salen del
plan, no del formulario. Probado en la base: el alumno A inserta y ve lo suyo,
el B no lo ve ni puede insertar en la sesión de A, y el check frena un EMOM con
más minutos que su duración.

Además, un día completado ya no se puede editar (`guardar_rutina_dia` lo
rechaza), así que el plan de un día con resultado queda congelado de todos modos.

## Comparación de progreso (preparado, no construido)

No existe hoy un sistema de avances para el alumno (el profe tiene "Récords" por
ejercicio, que es mejor peso). Para comparar "AMRAP 12' del 24/09 vs. 08/10":

```sql
select s.created_at, sb.rondas, sb.reps_extra
from sesion_bloques sb join sesiones s on s.id = sb.sesion_id
where s.alumno_id = :alumno and sb.firma = :firma
order by s.created_at;
```

`firma` = modalidad + duración/vueltas + ejercicios (id, reps normalizadas a
segundos si es tiempo, por lado, minuto) en orden. Por eso no sirve el id del
bloque: duplicar un día a otra semana crea bloques nuevos. Índice
`sesion_bloques_firma_idx`. Siguiente paso natural: en la tarjeta del resultado,
"La vez anterior: 4 rondas + 8 reps".

## Ejecución del alumno

- `BloqueCronometrado` (tarjeta en el bloque) → `ModoCronometrado` (pantalla
  completa por portal: los contenedores con `transform` atraparían un `fixed`).
- **Reloj por timestamps** (`Reloj` en `lib/bloques-cronometrados.ts`): inicio,
  pausa acumulada, momento de pausa. El transcurrido se calcula cada repintado
  con `Date.now()`; el intervalo (250 ms) sólo decide cada cuánto se repinta.
  No se atrasa con la pantalla bloqueada ni en otra pestaña, y al volver se
  refresca con `visibilitychange`.
- El reloj en curso y los resultados viven en el **borrador local de la
  sesión** (`lib/borrador-sesion.ts`): sobreviven a recargar la página y a
  minimizar la pantalla de ejecución.
- Cuenta regresiva de 3 s; **pantalla encendida** con Screen Wake Lock (si
  existe); **pitido** con Web Audio, habilitado por el toque de "Empezar"
  (Safari); **vibración** con `navigator.vibrate` (no-op en iOS). Todo es
  opcional: sin soporte, el reloj funciona igual.
- El feedback se dispara por **cambio de un valor calculado** (fase, minuto,
  últimos 3 segundos): al volver de segundo plano varios minutos después suena
  una sola vez, y pausado no suena.

## Modalidades futuras (no implementadas)

Sumar For Time, Tabata o intervalos = un valor más en `MODALIDADES` y en los
checks, más la columna de parámetro que falte (ej. `intervalo_segundos` para
E2MOM/Tabata, `descanso_segundos`), su rama en `estado…()` y en la pantalla de
ejecución. `sesion_bloques` ya admite resultados distintos por modalidad (el
check se amplía con la nueva rama).

## Dos bugs de `nutricion` corregidos de paso

1. `guardarSesionAction` consultaba una tabla `rutinas` que no existe (commit
   `f3733db`): con eso ningún alumno podía terminar un entrenamiento. Ahora lee
   `rutina_bloques` del día, que además trae lo que necesitan los resultados.
2. `AcordeonBloques` desmontaba el contenido de los bloques cerrados (commit
   `6c981f5`): como se envía leyendo el DOM, sólo viajaban las series del
   bloque abierto. Ahora los cerrados quedan montados con `hidden`.

`main` no tiene ninguno de los dos (usa `<details>` y otra versión de la acción).

## Al mergear

- La migración `20260924170000_bloques_amrap_emom.sql` ya está aplicada en la
  base compartida y es compatible con el código de `main`.
- Hasta el merge, un AMRAP/EMOM creado desde la preview de `nutricion` se vería
  como bloque normal (una serie por ejercicio) en la app de producción.
