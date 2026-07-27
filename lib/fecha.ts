const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/**
 * "Hoy" según el huso horario de Argentina (GMT-3), sin importar en qué huso
 * corre el servidor (Vercel corre en UTC). El Date que devuelve representa
 * el día calendario argentino como fecha local: el resto del código puede
 * seguir usando getFullYear/getMonth/getDate/setDate sobre él con total
 * normalidad, porque esas operaciones son consistentes entre sí sin
 * importar el huso real de la máquina.
 */
export function hoyArgentina(): Date {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const obtener = (tipo: "year" | "month" | "day") => Number(partes.find((p) => p.type === tipo)?.value);
  return new Date(obtener("year"), obtener("month") - 1, obtener("day"));
}

/** Formatea un Date "de calendario" (ver `hoyArgentina`) como "YYYY-MM-DD". */
export function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Igual que `fechaISO(hoyArgentina())` pero para un timestamp cualquiera (ej.
 * `sesiones.created_at`): convierte ese instante a su día calendario en
 * Argentina (GMT-3), no en el huso del servidor. Se usa para el heatmap y la
 * racha, que ahora se calculan sobre cuándo se completó realmente un día
 * (created_at) en vez de una fecha planificada.
 */
export function fechaISODesdeTimestamp(iso: string): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const obtener = (tipo: "year" | "month" | "day") => partes.find((p) => p.type === tipo)?.value;
  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
}

/**
 * ISO de un instante real (no de un "Date de calendario"): las 00:00:00 del
 * día `fecha` en huso horario de Argentina (GMT-3, sin horario de verano, por
 * eso el offset fijo `-03:00`). A diferencia de `fecha.toISOString()` —que
 * interpretaría `fecha` como medianoche en el huso del servidor (UTC en
 * Vercel), corriendo el instante 3hs— esto da el límite de día correcto en
 * Argentina. Se usa para armar límites `gte`/`lt` sobre columnas
 * timestamptz (ej. `sesiones.created_at`).
 */
export function inicioDeDiaArgentinaISO(fecha: Date): string {
  return `${fechaISO(fecha)}T00:00:00-03:00`;
}
