# Semana activa por fecha (vencimiento semanal)

## Contexto y motivación

El modelo semana/día (ver spec `2026-07-27-entrenamiento-semana-dia-design.md`) dejó a los días sin fecha fija, completables en cualquier orden y sin deadline. El profe ahora quiere reintroducir presión de calendario a nivel **semana** (no día): cada semana del plan pasa a tener una ventana real de 7 días, anclada a la fecha de inicio del ciclo del alumno, y solo se puede completar cualquier día de la **semana activa** — la anterior queda cerrada (lo no hecho se pierde) y la siguiente todavía no se puede tocar.

Confirmado con el usuario:

- El ancla es `alumnos.periodo_inicio` (ya existe), que pasa a ser **obligatorio** para que el alumno tenga un plan operable — sin él, se muestra un mensaje pidiendo que el profe defina la fecha de inicio, en vez del carrusel de semanas.
- Ventana de la Semana N: `[periodo_inicio + 7×(N−1), periodo_inicio + 7×(N−1) + 6]` (7 días corridos desde el ancla, no necesariamente lunes-a-domingo real).
- Un día de una semana ya vencida (pasada) que no se llegó a completar queda **bloqueado para siempre** — ni el alumno ni el "reabrir día" del profe lo recuperan; se perdió.
- Un día de una semana futura no se puede completar todavía (bloqueo también hacia adelante, no solo hacia atrás).
- Dentro de la semana activa, el alumno sigue pudiendo hacer los días en cualquier orden (sin cambios ahí).
- La racha pasa de "días reales consecutivos" a **"semanas consecutivas completadas al 100% a tiempo"**: se corta si a una semana ya cerrada le faltó un solo día. La semana activa en curso no cuenta todavía ni corta la racha (mismo principio que "hoy" no corta la racha diaria en el modelo viejo).
- El profe (admin) no tiene esta restricción: puede seguir armando semanas/días futuros con anticipación sin bloqueo alguno. El candado por fecha es exclusivamente del lado del alumno.
- Fuera de alcance: qué pasa si el profe cambia `periodo_inicio` después de que ya hay sesiones cargadas (corre las ventanas retroactivamente) — no se blinda especialmente.

## Diseño

### `lib/fecha.ts`

Nueva función:

```ts
/** Número de semana activa (1-indexed) para un ciclo que arrancó en `periodoInicio`, a partir de `hoy`. */
export function numeroSemanaActiva(periodoInicio: string, hoy: Date): number {
  const inicio = parsearFechaISO(periodoInicio); // fecha "de calendario", no instante
  const dias = Math.floor((hoy.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
  return Math.floor(dias / 7) + 1;
}
```

(reutiliza el patrón ya establecido de parsear `"YYYY-MM-DD"` como `Date` de calendario local, igual que el resto del archivo — no instantes UTC.)

### `lib/rutinas.ts` — `getPlanAlumno`

- Requiere `alumno.periodoInicio` no nulo para devolver un plan; si es nulo, devuelve `{ semanas: [], rachaActual: 0, sesionesEsteMes: 0, requierePeriodoInicio: true }` (nuevo campo en `PlanAlumno`).
- Calcula `numeroSemanaActiva` una vez con `hoyArgentina()`.
- Cada `EntrenamientoSemana` gana un campo `estado: "pasada" | "activa" | "futura"` derivado comparando `numeroSemana` contra la semana activa.
- Cada `EntrenamientoDia` gana un campo `vencido: boolean` = `estado de su semana === "pasada" && !sesion`.
- `calcularRacha` se reescribe: cuenta semanas consecutivas (numeroSemana < semanaActiva, de mayor a menor) donde **todos** los días tienen sesión, cortando en la primera semana incompleta. La semana activa no entra en el conteo.

### `app/entrenamientos/actions.ts` — `guardarSesionAction`

Nuevo chequeo server-side, además del existente ("¿ya tiene sesión?"): antes de insertar, se trae `entrenamiento_dias.numero_semana` + `alumnos.periodo_inicio` para ese `diaId`/alumno, se calcula la semana activa de hoy, y si `numero_semana` del día no coincide, se rechaza con "Ese día ya no está disponible." (mismo mensaje genérico tanto para vencido como para futuro, para no filtrar cuál de los dos es — mismo criterio que ya usa el chequeo de pertenencia).

### `app/entrenamientos/EntrenamientoDashboard.tsx`

- Al entrar, si `plan.requierePeriodoInicio`, muestra mensaje "Tu profe todavía no definió la fecha de inicio de tu ciclo." en vez del carrusel.
- El carrusel de semanas sigue igual (flechas + fila de días), pero:
  - Un día `vencido` se renderiza de solo lectura con un mensaje "No se llegó a completar. Esta semana ya venció." (mismo lugar donde hoy se renderiza `RegistrarEntrenamiento`/`PlanSoloLectura`).
  - Un día de una semana `futura` se renderiza de solo lectura con "Todavía no llegó esta semana.", sin importar si tiene plan cargado o no.
  - El botón de día vencido se pinta distinto al pendiente/completado (ej. tono apagado con ícono de bloqueo) para que se note a simple vista sin tener que abrirlo.

## Fuera de alcance

- No se toca el panel de admin (`AlumnoDetalle.tsx`, `ConstructorRutina.tsx`, `SelectorSemanaDia`): el profe sigue armando semanas/días sin restricción de fecha.
- No se migra retroactivamente nada si el profe cambia `periodo_inicio` con sesiones ya cargadas.
- El historial/heatmap (`getCalendarioActividad`) no cambia: sigue mostrando actividad real por fecha, sin relación con el concepto de "semana vencida".
