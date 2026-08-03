/**
 * Repeticiones planificadas para un ejercicio: "10" aplica igual a todas las
 * series; "8-8-6-4" da un valor distinto por serie, donde la cantidad de
 * valores define la cantidad de series (no hace falta llevarlas
 * sincronizadas a mano). No es server-only: se usa tanto en componentes
 * cliente (validar mientras se escribe, mostrar el objetivo) como en server
 * actions.
 */

export type TipoMedida = "repeticiones" | "tiempo";

/**
 * Cómo hay que leer el número cuando el ejercicio es por tiempo. No se
 * normaliza todo a segundos: "2 minutos" y "120 segundos" son la misma
 * duración pero no la misma intención, y el alumno carga en la unidad que el
 * profe eligió.
 */
export type UnidadTiempo = "segundos" | "minutos";

const TIPOS_MEDIDA_VALIDOS: readonly TipoMedida[] = ["repeticiones", "tiempo"];
const UNIDADES_TIEMPO_VALIDAS: readonly UnidadTiempo[] = ["segundos", "minutos"];

/** Valida un valor de forma desconocida (ej. FormData/JSON) como TipoMedida; null si no matchea. */
export function parsearTipoMedida(valor: unknown): TipoMedida | null {
  return typeof valor === "string" && (TIPOS_MEDIDA_VALIDOS as readonly string[]).includes(valor)
    ? (valor as TipoMedida)
    : null;
}

/** Igual que `parsearTipoMedida` pero para la unidad; null si no matchea. */
export function parsearUnidadTiempo(valor: unknown): UnidadTiempo | null {
  return typeof valor === "string" && (UNIDADES_TIEMPO_VALIDAS as readonly string[]).includes(valor)
    ? (valor as UnidadTiempo)
    : null;
}

type OpcionesMedida = {
  porLado?: boolean;
  tipoMedida?: TipoMedida;
  unidadTiempo?: UnidadTiempo;
  /** El objetivo no es un número: el alumno hace las que le salgan. Ver `formatearRepeticiones`. */
  alFallo?: boolean;
};

/** "min"/"s" si es por tiempo (según la unidad), "" si es por repeticiones. */
export function unidadCorta(opciones?: OpcionesMedida): string {
  if (opciones?.tipoMedida !== "tiempo") return "";
  return opciones?.unidadTiempo === "minutos" ? "min" : "s";
}

/** "x2" si es por lado, "s"/"min" si es por tiempo, "sx2" si las dos, "" si ninguna. */
export function sufijoMedida(opciones?: OpcionesMedida): string {
  const lado = opciones?.porLado ?? false;
  return `${unidadCorta(opciones)}${lado ? "x2" : ""}`;
}

/** Etiqueta de la columna donde el alumno carga lo que hizo: "Reps", "Seg" o "Min". */
export function etiquetaColumnaCarga(opciones?: OpcionesMedida): string {
  if (opciones?.tipoMedida !== "tiempo") return "Reps";
  return opciones?.unidadTiempo === "minutos" ? "Min" : "Seg";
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
 * "x2" (por lado), "s"/"min" (por tiempo), "sx2" (las dos), a partir
 * de lib/repeticiones.ts:sufijoMedida.
 *
 * Al fallo gana sobre todo lo demás: el número por serie se sigue guardando
 * (para no perderlo si el profe apaga el toggle) pero no se muestra, porque
 * el objetivo justamente no es un número.
 */
export function formatearRepeticiones(series: number, repeticiones: string, opciones?: OpcionesMedida): string {
  if (opciones?.alFallo) return `${series}x fallo`;
  const base = esRepeticionesVariable(repeticiones) ? repeticiones : `${series}x${repeticiones}`;
  return `${base}${sufijoMedida(opciones)}`;
}

/** Igual pero en palabras, para el "Objetivo:" que lee el alumno. */
export function formatearObjetivo(series: number, repeticiones: string, opciones?: OpcionesMedida): string {
  if (opciones?.alFallo) return `${series} serie${series === 1 ? "" : "s"} al fallo`;
  return formatearRepeticiones(series, repeticiones, opciones);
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
