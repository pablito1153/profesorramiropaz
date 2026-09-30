/**
 * Historial de actividad del alumno: rutinas del profe (sesiones) y
 * actividades extra que cargó él, mezcladas por día. Todo se deriva de esas
 * dos listas en el cliente (resumen del mes, puntos del calendario, últimas
 * actividades): no hay métricas guardadas aparte. Fechas "YYYY-MM-DD" de
 * Argentina, leídas como día calendario.
 */
import { formatearDuracion } from "./actividades-extra";

export type Mes = { anio: number; mes: number }; // mes 1-12

export function mesDeFecha(fecha: string): Mes {
  const [anio, mes] = fecha.split("-").map(Number);
  return { anio, mes };
}

/** Para comparar meses: 2026-09 → 24321. */
export function indiceMes({ anio, mes }: Mes): number {
  return anio * 12 + (mes - 1);
}

export function moverMes(actual: Mes, delta: number): Mes {
  const i = indiceMes(actual) + delta;
  return { anio: Math.floor(i / 12), mes: (i % 12) + 1 };
}

/**
 * Hasta dónde se puede navegar: del mes del primer registro al mes de hoy.
 * Sin registros, sólo el mes de hoy.
 */
export function rangoMeses(fechas: string[], hoyISO: string): { desde: Mes; hasta: Mes } {
  const hasta = mesDeFecha(hoyISO);
  const primera = fechas.reduce<string | null>((min, f) => (min === null || f < min ? f : min), null);
  const desde = primera && primera < hoyISO ? mesDeFecha(primera) : hasta;
  return { desde, hasta };
}

export type ResumenMes = { entrenamientos: number; actividades: number; minutosActividad: number };

export function resumenMes(
  sesiones: { fecha: string }[],
  actividades: { fecha: string; duracionMinutos: number }[],
  { anio, mes }: Mes,
): ResumenMes {
  const prefijo = `${anio}-${String(mes).padStart(2, "0")}-`;
  const delMes = actividades.filter((a) => a.fecha.startsWith(prefijo));
  return {
    entrenamientos: sesiones.filter((s) => s.fecha.startsWith(prefijo)).length,
    actividades: delMes.length,
    minutosActividad: delMes.reduce((total, a) => total + a.duracionMinutos, 0),
  };
}

/** Qué hubo cada día, para los puntos del calendario. */
export function marcasPorDia(sesiones: { fecha: string }[], actividades: { fecha: string }[]) {
  const marcas = new Map<string, { entrenamiento: boolean; extra: boolean }>();
  const dia = (fecha: string) => marcas.get(fecha) ?? marcas.set(fecha, { entrenamiento: false, extra: false }).get(fecha)!;
  for (const s of sesiones) dia(s.fecha).entrenamiento = true;
  for (const a of actividades) dia(a.fecha).extra = true;
  return marcas;
}

export type ItemActividad<S, A> =
  | { tipo: "entrenamiento"; fecha: string; sesion: S }
  | { tipo: "extra"; fecha: string; actividad: A };

/**
 * Rutinas y actividades en una sola línea de tiempo, la más reciente primero.
 * Las dos listas ya vienen ordenadas de más nueva a más vieja; en el mismo
 * día va primero la rutina.
 */
export function lineaDeTiempo<S extends { fecha: string }, A extends { fecha: string }>(
  sesiones: S[],
  actividades: A[],
): ItemActividad<S, A>[] {
  const items: ItemActividad<S, A>[] = [
    ...sesiones.map((sesion) => ({ tipo: "entrenamiento" as const, fecha: sesion.fecha, sesion })),
    ...actividades.map((actividad) => ({ tipo: "extra" as const, fecha: actividad.fecha, actividad })),
  ];
  // sort es estable: a igual fecha se respeta el orden de arriba (rutinas primero, cada lista en su orden).
  return items.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
}

/** Duración de una sesión según el cronómetro, redondeada al minuto; null si no se usó. */
export function duracionSesion(segundos: number | null): string | null {
  if (!segundos || segundos < 30) return null;
  return formatearDuracion(Math.max(1, Math.round(segundos / 60)));
}

/** "58 min · 6 ejercicios", sólo con lo que haya. */
export function detalleSesion(sesion: { duracionSegundos: number | null; ejercicios: unknown[] }): string {
  const partes: string[] = [];
  const duracion = duracionSesion(sesion.duracionSegundos);
  if (duracion) partes.push(duracion);
  const n = sesion.ejercicios.length;
  if (n > 0) partes.push(`${n} ${n === 1 ? "ejercicio" : "ejercicios"}`);
  return partes.join(" · ");
}
