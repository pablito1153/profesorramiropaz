/**
 * Repeticiones planificadas para un ejercicio: "10" aplica igual a todas las
 * series; "8-8-6-4" da un valor distinto por serie, donde la cantidad de
 * valores define la cantidad de series (no hace falta llevarlas
 * sincronizadas a mano). No es server-only: se usa tanto en componentes
 * cliente (validar mientras se escribe, mostrar el objetivo) como en server
 * actions.
 */

/** Solo dígitos y guiones — para sanear mientras se escribe, sin bloquear estados intermedios como "8-". */
export function sanearRepeticiones(valor: string): string {
  return valor.replace(/[^\d-]/g, "");
}

/** true si trae un valor por serie en vez de uno solo para todas. */
export function esRepeticionesVariable(repeticiones: string): boolean {
  return repeticiones.includes("-");
}

/** "8-8-6-4" → [8, 8, 6, 4]; "10" → [10]. */
export function parsearRepeticiones(repeticiones: string): number[] {
  return repeticiones.split("-").map(Number);
}

/** Uno o más enteros positivos separados por guiones ("10" o "8-8-6-4"). */
export function repeticionesValidas(repeticiones: string): boolean {
  if (!/^\d+(-\d+)*$/.test(repeticiones)) return false;
  return parsearRepeticiones(repeticiones).every((n) => n > 0);
}

/** Si son variables, la cantidad de valores tiene que coincidir con `series`. */
export function seriesCoincideConRepeticiones(series: number, repeticiones: string): boolean {
  return !esRepeticionesVariable(repeticiones) || parsearRepeticiones(repeticiones).length === series;
}

/** "4x10" para uniforme; el detalle tal cual ("8-8-6-4") para variable, ahí la cantidad de series ya se lee sola. */
export function formatearRepeticiones(series: number, repeticiones: string): string {
  return esRepeticionesVariable(repeticiones) ? repeticiones : `${series}x${repeticiones}`;
}

/** El objetivo de reps para una serie puntual (1-indexada), sea el plan uniforme o variable. */
export function repeticionesDeLaSerie(repeticiones: string, numeroSerie: number): number {
  const valores = parsearRepeticiones(repeticiones);
  return valores[numeroSerie - 1] ?? valores[0] ?? 0;
}

/** El array completo de reps objetivo, una entrada por serie — expande el valor uniforme si hace falta. */
export function valoresPorSerie(series: number, repeticiones: string): number[] {
  if (esRepeticionesVariable(repeticiones)) return parsearRepeticiones(repeticiones);
  const valor = parsearRepeticiones(repeticiones)[0] ?? 0;
  return Array.from({ length: series }, () => valor);
}

/** El string a guardar a partir de un array editado a mano: uniforme si todos los valores coinciden, variable si no. */
export function arregloARepeticiones(valores: number[]): string {
  const distintos = new Set(valores);
  return distintos.size <= 1 ? String(valores[0] ?? 0) : valores.join("-");
}
