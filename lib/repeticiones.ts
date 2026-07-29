/**
 * Repeticiones planificadas para un ejercicio: "10" aplica igual a todas las
 * series; "8-8-6-4" da un valor distinto por serie, donde la cantidad de
 * valores define la cantidad de series (no hace falta llevarlas
 * sincronizadas a mano). No es server-only: se usa tanto en componentes
 * cliente (validar mientras se escribe, mostrar el objetivo) como en server
 * actions.
 */

export type TipoMedida = "repeticiones" | "tiempo";

const TIPOS_MEDIDA_VALIDOS: readonly TipoMedida[] = ["repeticiones", "tiempo"];

/** Valida un valor de forma desconocida (ej. FormData/JSON) como TipoMedida; null si no matchea. */
export function parsearTipoMedida(valor: unknown): TipoMedida | null {
  return typeof valor === "string" && (TIPOS_MEDIDA_VALIDOS as readonly string[]).includes(valor)
    ? (valor as TipoMedida)
    : null;
}

type OpcionesMedida = { porLado?: boolean; tipoMedida?: TipoMedida };

/** "x2" si es por lado, "s" si es por tiempo, "sx2" si las dos, "" si ninguna. */
export function sufijoMedida(opciones?: OpcionesMedida): string {
  const tiempo = opciones?.tipoMedida === "tiempo";
  const lado = opciones?.porLado ?? false;
  return `${tiempo ? "s" : ""}${lado ? "x2" : ""}`;
}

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

/**
 * "4x10" para uniforme; el detalle tal cual ("8-8-6-4") para variable, ahí la
 * cantidad de series ya se lee sola. `opciones` agrega el sufijo de unidad:
 * "x2" (por lado), "s" (por tiempo, en segundos), "sx2" (las dos), a partir
 * de lib/repeticiones.ts:sufijoMedida.
 */
export function formatearRepeticiones(series: number, repeticiones: string, opciones?: OpcionesMedida): string {
  const base = esRepeticionesVariable(repeticiones) ? repeticiones : `${series}x${repeticiones}`;
  return `${base}${sufijoMedida(opciones)}`;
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

/** Cambia el valor objetivo de una serie puntual (0-indexada), preservando el resto. */
export function conValorDeSerieCambiado(
  series: number,
  repeticiones: string,
  indice: number,
  nuevoValor: number,
): { series: number; repeticiones: string } {
  const valores = valoresPorSerie(series, repeticiones).map((v, i) => (i === indice ? nuevoValor : v));
  return { series: valores.length, repeticiones: arregloARepeticiones(valores) };
}

/**
 * Cambia la cantidad de series a `nuevaCantidad` (mínimo 1): si crece, las
 * series nuevas repiten el valor de la última existente; si se achica,
 * trunca desde el final.
 */
export function conCantidadDeSeriesCambiada(
  series: number,
  repeticiones: string,
  nuevaCantidad: number,
): { series: number; repeticiones: string } {
  const cantidad = Math.max(1, Math.floor(nuevaCantidad) || 1);
  const valores = valoresPorSerie(series, repeticiones);
  const ultimo = valores[valores.length - 1] ?? 10;
  const nuevos = Array.from({ length: cantidad }, (_, i) => valores[i] ?? ultimo);
  return { series: nuevos.length, repeticiones: arregloARepeticiones(nuevos) };
}
