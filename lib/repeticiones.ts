/**
 * Repeticiones planificadas para un ejercicio: "10" aplica igual a todas las
 * series; "8-8-6-4" da un valor distinto por serie, donde la cantidad de
 * valores define la cantidad de series (no hace falta llevarlas
 * sincronizadas a mano). No es server-only: se usa tanto en componentes
 * cliente (validar mientras se escribe, mostrar el objetivo) como en server
 * actions.
 */

import { formatearBajadas, parsearBajadas } from "./drop-set";

export type TipoMedida = "repeticiones" | "tiempo";

/**
 * Cómo hay que leer el número guardado cuando el ejercicio es por tiempo.
 *
 * Todo lo que se carga hoy se guarda en segundos totales: la duración se
 * escribe en dos campos (minutos y segundos) que se suman, así que la unidad
 * dejó de ser una decisión del profe. `"minutos"` sobrevive sólo para las filas
 * que quedaron de cuando sí se elegía —siguen valiendo lo mismo que el día que
 * se guardaron— y se convierten solas la próxima vez que se editan. Por eso
 * nada lee el número crudo: todo pasa por `aSegundos`.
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
  /** Drop set: repeticiones de cada bajada ("8-6-10"), o null si no es. Ver lib/drop-set.ts. */
  bajadas?: string | null;
};

const SEGUNDOS_POR_MINUTO = 60;

/**
 * Los segundos que vale un número guardado. Es el único punto donde importa
 * con qué unidad se escribió la fila, y por eso todo lo demás lo usa en vez de
 * mirar `unidadTiempo` por su cuenta.
 */
export function aSegundos(valor: number, unidadTiempo?: UnidadTiempo): number {
  return unidadTiempo === "minutos" ? valor * SEGUNDOS_POR_MINUTO : valor;
}

/** Reparte un total en los dos campos que se ven en pantalla. */
export function partirTiempo(segundosTotales: number): { minutos: number; segundos: number } {
  const total = Math.max(0, Math.floor(segundosTotales));
  return { minutos: Math.floor(total / SEGUNDOS_POR_MINUTO), segundos: total % SEGUNDOS_POR_MINUTO };
}

/**
 * Lo inverso, y a propósito sin normalizar la entrada: 1 minuto y 90 segundos
 * son 150 segundos, no un error a corregir mientras se escribe. Al reabrir el
 * editor eso se ve repartido como 2:30, que es la misma duración.
 */
export function combinarTiempo(minutos: number, segundos: number): number {
  const total = Math.floor(minutos) * SEGUNDOS_POR_MINUTO + Math.floor(segundos);
  return Math.max(0, total);
}

/** "45s" abajo del minuto, "2:30" de ahí en adelante. */
export function formatearTiempo(segundosTotales: number): string {
  const { minutos, segundos } = partirTiempo(segundosTotales);
  if (minutos === 0) return `${segundos}s`;
  return `${minutos}:${String(segundos).padStart(2, "0")}`;
}

/**
 * Un valor que el alumno ya registró, listo para mostrar: duración con formato
 * si el ejercicio es por tiempo, el número pelado si es por repeticiones.
 */
export function formatearValorRegistrado(valor: number, opciones?: OpcionesMedida): string {
  if (opciones?.tipoMedida !== "tiempo") return String(valor);
  return formatearTiempo(aSegundos(valor, opciones.unidadTiempo));
}

/** "x2" si es por lado, "" si no. La unidad ya no se sufija: va dentro del tiempo formateado. */
export function sufijoMedida(opciones?: OpcionesMedida): string {
  return opciones?.porLado ? "x2" : "";
}

/** Etiqueta de la columna donde el alumno carga lo que hizo. */
export function etiquetaColumnaCarga(opciones?: OpcionesMedida): string {
  return opciones?.tipoMedida === "tiempo" ? "Tiempo" : "Reps";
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
 * cantidad de series ya se lee sola. Por tiempo cada valor se muestra como
 * duración ("4x2:30", "45s-30s"), así que el número nunca aparece crudo: un
 * objetivo de 150 se lee 2:30 y no "150". `opciones` agrega "x2" si es por lado.
 *
 * Al fallo gana sobre todo lo demás: el número por serie se sigue guardando
 * (para no perderlo si el profe apaga el toggle) pero no se muestra, porque
 * el objetivo justamente no es un número.
 */
export function formatearRepeticiones(series: number, repeticiones: string, opciones?: OpcionesMedida): string {
  const lado = sufijoMedida(opciones);
  // Drop set: las bajadas reemplazan a las repeticiones por serie, que quedan
  // guardadas pero no aplican (mismo criterio que al fallo).
  const bajadas = parsearBajadas(opciones?.bajadas);
  if (bajadas) {
    const detalle = opciones?.alFallo ? `${bajadas.length} bajadas al fallo` : formatearBajadas(bajadas);
    return `${series}x drop set (${detalle})${lado}`;
  }
  if (opciones?.alFallo) return `${series}x fallo`;

  if (opciones?.tipoMedida === "tiempo") {
    const duraciones = parsearRepeticiones(repeticiones).map((v) =>
      formatearTiempo(aSegundos(v, opciones.unidadTiempo)),
    );
    const base = esRepeticionesVariable(repeticiones)
      ? duraciones.join("-")
      : `${series}x${duraciones[0] ?? "0s"}`;
    return `${base}${lado}`;
  }

  const base = esRepeticionesVariable(repeticiones) ? repeticiones : `${series}x${repeticiones}`;
  return `${base}${lado}`;
}

/** Igual pero en palabras, para el "Objetivo:" que lee el alumno. */
export function formatearObjetivo(series: number, repeticiones: string, opciones?: OpcionesMedida): string {
  const bajadas = parsearBajadas(opciones?.bajadas);
  if (bajadas) {
    const cuantas = `${series} serie${series === 1 ? "" : "s"} en drop set`;
    const lado = opciones?.porLado ? " por lado" : "";
    return opciones?.alFallo
      ? `${cuantas}${lado}: ${bajadas.length} bajadas, cada una al fallo`
      : `${cuantas}${lado}: ${formatearBajadas(bajadas)}`;
  }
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

/**
 * Los pasos que se ofrecen como atajo en el constructor: 0 es "todas iguales",
 * el resto suma o resta esa cantidad serie a serie.
 */
export const PASOS_DE_PROGRESION: readonly number[] = [0, 1, 2, -1, -2];

/**
 * Las repeticiones de una progresión: arranca en `primero` y suma `paso` en
 * cada serie ("8, +1, 4 series" → 8-9-10-11). Nunca baja de 1, porque una
 * serie de 0 repeticiones no es válida (ver `repeticionesValidas`).
 */
export function escalera(primero: number, paso: number, cantidad: number): number[] {
  const largo = Math.max(1, Math.floor(cantidad) || 1);
  return Array.from({ length: largo }, (_, i) => Math.max(1, primero + paso * i));
}

/**
 * El paso de una progresión ya armada: la diferencia entre series si es la
 * misma en todas (0 si son iguales o hay una sola), null si no siguen ninguna.
 */
export function pasoDeEscalera(valores: number[]): number | null {
  if (valores.length < 2) return 0;
  const paso = valores[1] - valores[0];
  return valores.every((v, i) => i === 0 || v - valores[i - 1] === paso) ? paso : null;
}

/**
 * Progresión entre semanas: cuántas repeticiones suma (o resta) el ejercicio
 * por cada semana que avanza. Se guarda en el ejercicio y sólo actúa al copiar
 * la rutina a una semana posterior (duplicar un día, pegar una semana): las
 * semanas ya cargadas no se tocan solas. 0 = igual todas las semanas.
 */
export const PROGRESION_SEMANAL_MIN = -2;
export const PROGRESION_SEMANAL_MAX = 2;
/** En el orden en que se muestran: de la que más baja a la que más sube. */
export const PASOS_DE_PROGRESION_SEMANAL: readonly number[] = [-2, -1, 0, 1, 2];

/** Valida lo que llega del cliente: undefined si no vino la clave, "invalido" si vino mal. */
export function parsearProgresionSemanal(valor: unknown): number | undefined | "invalido" {
  if (valor === undefined) return undefined;
  if (typeof valor !== "number" || !Number.isInteger(valor)) return "invalido";
  if (valor < PROGRESION_SEMANAL_MIN || valor > PROGRESION_SEMANAL_MAX) return "invalido";
  return valor;
}

/**
 * La progresión semanal es de repeticiones: no aplica a un objetivo por
 * tiempo, ni "al fallo" (no hay número), ni dentro de un AMRAP/EMOM.
 */
export function aplicaProgresionSemanal(opciones: {
  tipoMedida: TipoMedida;
  alFallo: boolean;
  cronometrado: boolean;
  /** Un drop set tampoco: sus repeticiones son las de las bajadas. */
  bajadas?: string | null;
}): boolean {
  return opciones.tipoMedida === "repeticiones" && !opciones.alFallo && !opciones.cronometrado && !opciones.bajadas;
}

/** "+1/sem", "−2/sem"; "" si no progresa. */
export function etiquetaProgresionSemanal(paso: number): string {
  if (paso === 0) return "";
  return `${paso > 0 ? "+" : "−"}${Math.abs(paso)}/sem`;
}

/**
 * Las repeticiones del mismo ejercicio `semanas` semanas más adelante. Mueve
 * todas las series por igual (una escalera sigue siendo escalera) y nunca baja
 * de 1. Conserva una entrada por serie: la cantidad de series no cambia.
 */
export function conProgresionSemanal(repeticiones: string, pasoPorSemana: number, semanas: number): string {
  if (pasoPorSemana === 0 || semanas <= 0) return repeticiones;
  return parsearRepeticiones(repeticiones)
    .map((v) => Math.max(1, v + pasoPorSemana * semanas))
    .join("-");
}
