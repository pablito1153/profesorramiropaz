/**
 * Ayuda visual del constructor: cuánto hace que un alumno tuvo cada ejercicio
 * en su rutina o lo registró en una sesión. Todo puro; la consulta vive en
 * `rutina-admin.ts`. Las fechas son "AAAA-MM-DD" (o un timestamp, del que se
 * toma la parte de fecha): el servidor ya las pasa a hora de Argentina.
 */

export const SEMANAS_RECIENTE = 6;
const MS_DIA = 86_400_000;

/** Fecha "AAAA-MM-DD" a un número de día (UTC), o null si no es una fecha válida. */
function numeroDeDia(fecha: string | null | undefined): number | null {
  if (!fecha) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / MS_DIA);
}

function numeroDeHoy(hoy: Date): number {
  return Math.floor(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) / MS_DIA);
}

/** Días desde esa fecha hasta hoy (0 si es hoy o futura); null si no hay fecha válida. */
function diasDesdeUso(fecha: string | null | undefined, hoy: Date): number | null {
  const n = numeroDeDia(fecha);
  if (n === null) return null;
  return Math.max(0, numeroDeHoy(hoy) - n);
}

export type FilaUso = { ejercicioId: string; fecha: string };

/** ejercicioId → fecha ("AAAA-MM-DD") más reciente de uso. Descarta filas sin id o con fecha inválida. */
export function ultimoUsoPorEjercicio(filas: FilaUso[]): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const fila of filas) {
    if (!fila.ejercicioId) continue;
    const dia = numeroDeDia(fila.fecha);
    if (dia === null) continue;
    const fecha = fila.fecha.slice(0, 10);
    const actual = mapa[fila.ejercicioId];
    if (actual === undefined || dia > (numeroDeDia(actual) ?? -Infinity)) mapa[fila.ejercicioId] = fecha;
  }
  return mapa;
}

/** "usado hoy", "usado ayer", "usado hace 4 días", "usado hace 2 sem"; null si no hay uso. */
export function etiquetaUso(fecha: string | null | undefined, hoy: Date): string | null {
  const dias = diasDesdeUso(fecha, hoy);
  if (dias === null) return null;
  if (dias === 0) return "usado hoy";
  if (dias === 1) return "usado ayer";
  if (dias < 7) return `usado hace ${dias} días`;
  return `usado hace ${Math.floor(dias / 7)} sem`;
}

/** true si se usó dentro de las últimas `semanas` (el borde cuenta). Futuro = reciente. */
export function esReciente(fecha: string | null | undefined, hoy: Date, semanas = SEMANAS_RECIENTE): boolean {
  const dias = diasDesdeUso(fecha, hoy);
  return dias !== null && dias <= semanas * 7;
}

/**
 * Los nunca usados primero, después del uso más antiguo al más reciente; los
 * empates por nombre. Devuelve una copia y, ante nombre igual, conserva el orden
 * de entrada (sort estable).
 */
export function ordenarMenosUsadosPrimero<T extends { id: string; nombre: string }>(
  ejercicios: T[],
  mapa: Record<string, string>,
): T[] {
  const clave = (e: T) => numeroDeDia(mapa[e.id]) ?? -Infinity;
  return [...ejercicios].sort((a, b) => {
    const ka = clave(a);
    const kb = clave(b);
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.nombre.localeCompare(b.nombre, "es");
  });
}

/** Lo que el constructor de un alumno recibe del servidor: el mapa de último uso y el "hoy" (AAAA-MM-DD) con el que se calculó. */
export type UsoEjercicios = { ultimoUso: Record<string, string>; hoyISO: string };

/** "AAAA-MM-DD" a Date local (mediodía no hace falta: sólo se usan año, mes y día). */
export function fechaDesdeISO(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, (m ?? 1) - 1, d ?? 1);
}
