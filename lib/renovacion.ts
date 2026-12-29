import { claveMes, fechaISO, MESES } from "./fecha";

/**
 * Cuentas de las renovaciones (de a uno y en tanda): cuándo arranca el período
 * nuevo y a qué mes va la plata. Módulo puro, con fechas "YYYY-MM-DD" y meses
 * "YYYY-MM": lo usan la pantalla y el servidor.
 */

/** Hasta cuántos días después de vencido se sigue renovando "pegado" al período anterior. */
export const DIAS_DE_CONTINUIDAD = 7;

/** Tope de semanas que se pueden sumar de una vez. */
export const MAX_SEMANAS_A_SUMAR = 12;

export function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return fechaISO(new Date(anio, mes - 1, dia + dias));
}

/**
 * Cuándo arranca el período nuevo si se renueva hoy: el día siguiente al
 * vencimiento, para que no quede ningún hueco. Al que venció hace más de una
 * semana (o nunca tuvo período) no se le cobran días que no vino: arranca hoy.
 */
export function inicioDeRenovacion(periodoFin: string | null, hoy: string): string {
  if (!periodoFin) return hoy;
  const siguiente = sumarDias(periodoFin, 1);
  return siguiente < sumarDias(hoy, -DIAS_DE_CONTINUIDAD) ? hoy : siguiente;
}

/**
 * El mes al que corresponde la cuota de un período: donde cae la mitad de su
 * primer mes. Uno de 4 semanas que arranca el 29/12 es de enero; uno que
 * arranca el 5/12, de diciembre.
 */
export function mesDeLaCuota(inicio: string, cantidadSemanas: number): string {
  const semanas = Math.min(Math.max(cantidadSemanas, 1), 4);
  return sumarDias(inicio, Math.floor((semanas * 7) / 2)).slice(0, 7);
}

/** Los meses para elegir a cuál va la plata: este, el que viene y el que le corresponde al período. */
export function mesesParaLaPlata(hoy: string, sugerido: string): string[] {
  const [anio, mes] = hoy.split("-").map(Number);
  const siguiente = mes === 12 ? claveMes(anio + 1, 1) : claveMes(anio, mes + 1);
  return [...new Set([hoy.slice(0, 7), siguiente, sugerido])].sort();
}

/** "2027-01" → "enero 2027" */
export function etiquetaMes(clave: string): string {
  const [anio, mes] = clave.split("-").map(Number);
  return `${MESES[mes - 1].toLowerCase()} ${anio}`;
}

/**
 * La fecha de cobro que hace que la plata cuente en ese mes. Finanzas suma cada
 * cobro en el mes de su `fecha_pago`: si es el mes en curso va la fecha de hoy;
 * si es otro, el día 1 de ese mes. null si el mes no es válido (o es de hace
 * más de un año, o de más de un año adelante: sería un error de tipeo).
 */
export function fechaDeCobro(mes: string, hoy: string): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return null;
  const actual = hoy.slice(0, 7);
  if (mes === actual) return hoy;
  const enMeses = (clave: string) => Number(clave.slice(0, 4)) * 12 + Number(clave.slice(5));
  return Math.abs(enMeses(mes) - enMeses(actual)) > 12 ? null : `${mes}-01`;
}

/** El mes que más se repite, para proponer uno solo cuando se renueva a varios. */
export function mesMasRepetido(meses: string[]): string | null {
  const veces = new Map<string, number>();
  for (const m of meses) veces.set(m, (veces.get(m) ?? 0) + 1);
  return [...veces].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
}
