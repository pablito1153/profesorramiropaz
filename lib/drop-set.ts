/**
 * Drop sets (pedido del profe, 2026-11-25): cada serie del ejercicio se hace
 * en varias bajadas seguidas, sin descanso entre ellas: "8 con 50 kg, bajás a
 * 40 y hacés 6, bajás a 20 y hacés 10".
 *
 * El profe planifica cuántas bajadas y las repeticiones de cada una
 * (`bajadas` = "8-6-10", igual para todas las series del ejercicio); los kilos
 * de cada bajada los anota el alumno mientras entrena, como en cualquier
 * serie. Lo registrado son varias filas de `sesion_series` con el mismo
 * `numero_serie` y su `bajada` (1, 2, 3…).
 *
 * Módulo puro, sin imports: lo usan el constructor, la pantalla del alumno, el
 * server action y `lib/repeticiones.ts` para formatear.
 */

export const BAJADAS_MIN = 2;
export const BAJADAS_MAX = 6;

/** Mismo formato que el CHECK de la base: de 2 a 6 enteros positivos separados por guiones. */
const FORMATO_BAJADAS = /^[1-9]\d*(-[1-9]\d*){1,5}$/;

export function bajadasValidas(bajadas: string): boolean {
  return FORMATO_BAJADAS.test(bajadas);
}

/** "8-6-10" → [8, 6, 10]; null (no es drop set) → null. */
export function parsearBajadas(bajadas: string | null | undefined): number[] | null {
  if (!bajadas) return null;
  return bajadas.split("-").map(Number);
}

export function bajadasATexto(valores: number[]): string {
  return valores.map((v) => Math.max(1, Math.floor(v) || 1)).join("-");
}

export function esDropSet(ejercicio: { bajadas?: string | null }): boolean {
  return Boolean(ejercicio.bajadas);
}

/**
 * Las bajadas con las que arranca un ejercicio al prenderle el drop set: tres,
 * todas con las repeticiones que ya tenía la primera serie. El profe después
 * las ajusta.
 */
export function bajadasPorDefecto(repeticionesPrimeraSerie: number): string {
  const n = repeticionesPrimeraSerie > 0 ? repeticionesPrimeraSerie : 10;
  return bajadasATexto([n, n, n]);
}

/** Cambia las repeticiones de una bajada (0-indexada). */
export function conBajadaCambiada(bajadas: string, indice: number, valor: number): string {
  const valores = parsearBajadas(bajadas) ?? [];
  return bajadasATexto(valores.map((v, i) => (i === indice ? valor : v)));
}

/** Agrega o quita bajadas desde el final, entre 2 y 6; las nuevas repiten la última. */
export function conCantidadDeBajadas(bajadas: string, cantidad: number): string {
  const valores = parsearBajadas(bajadas) ?? [];
  const largo = Math.min(BAJADAS_MAX, Math.max(BAJADAS_MIN, Math.floor(cantidad) || BAJADAS_MIN));
  const ultima = valores[valores.length - 1] ?? 10;
  return bajadasATexto(Array.from({ length: largo }, (_, i) => valores[i] ?? ultima));
}

/**
 * Lo que llega del cliente en el payload del día: undefined si no vino la
 * clave (bundle viejo, el RPC conserva lo guardado), null si no es drop set,
 * el texto si es válido, "invalido" si no.
 */
export function parsearBajadasPayload(valor: unknown): string | null | undefined | "invalido" {
  if (valor === undefined) return undefined;
  if (valor === null || valor === "") return null;
  if (typeof valor !== "string" || !bajadasValidas(valor)) return "invalido";
  return valor;
}

/** "8 → 6 → 10" */
export function formatearBajadas(valores: number[]): string {
  return valores.join(" → ");
}

/**
 * La clave del estado (y el sufijo del `name` del input) de una bajada. La
 * serie entera sigue usando `<id>-<serie>` para la marca de "hecha", que es la
 * que arranca el descanso: así el descanso sale al terminar la serie completa
 * y no entre bajadas.
 */
export function sufijoBajada(numeroSerie: number, bajada: number): string {
  return `${numeroSerie}-b${bajada}`;
}

type FilaSerie = { numeroSerie: number; bajada?: number | null };

/** Orden de lectura: por serie y, adentro, por bajada. */
export function compararSeries(a: FilaSerie, b: FilaSerie): number {
  return a.numeroSerie - b.numeroSerie || (a.bajada ?? 0) - (b.bajada ?? 0);
}

/**
 * Las filas registradas agrupadas por serie: una serie normal es un grupo de
 * una fila; un drop set, un grupo con una fila por bajada. Respeta el orden
 * de `compararSeries`.
 */
export function agruparPorSerie<T extends FilaSerie>(series: T[]): { numeroSerie: number; tramos: T[] }[] {
  const grupos: { numeroSerie: number; tramos: T[] }[] = [];
  for (const serie of [...series].sort(compararSeries)) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.numeroSerie === serie.numeroSerie) ultimo.tramos.push(serie);
    else grupos.push({ numeroSerie: serie.numeroSerie, tramos: [serie] });
  }
  return grupos;
}

/** Cuántas series hizo de verdad: las bajadas de un drop set cuentan como una sola. */
export function cantidadDeSeries(series: FilaSerie[]): number {
  return new Set(series.map((s) => s.numeroSerie)).size;
}
