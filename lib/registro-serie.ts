/**
 * La carga de una serie mientras se entrena: de qué kilos se parte, cómo se
 * ajustan y cómo se lee lo cargado. Módulo puro: lo usan la pantalla de
 * entrenamiento y sus tests.
 */

import { parsearBajadas, sufijoBajada } from "./drop-set";
import { pesoDeFila, type SerieConPeso } from "./progreso";
import { combinarTiempo, formatearTiempo, type TipoMedida } from "./repeticiones";

/**
 * Lo tecleado en una serie. Por repeticiones se usa `repeticiones`; por tiempo,
 * `minutos` y `segundos`. Todo es texto y no números porque el campo tiene que
 * poder quedar vacío mientras el alumno escribe.
 *
 * `completa` es "1" o "": la marca de serie hecha. Es sólo de pantalla (ordena
 * qué sigue y arranca el descanso); no viaja al servidor.
 */
export type ValorSerie = {
  peso: string;
  repeticiones: string;
  minutos: string;
  segundos: string;
  completa: string;
};

export const SERIE_VACIA: ValorSerie = { peso: "", repeticiones: "", minutos: "", segundos: "", completa: "" };

/** El estado de toda la carga del día, por clave de serie (ver `claveDeSerie`). */
export type ValoresCargados = Record<string, ValorSerie>;

/**
 * El número que viaja al servidor por una serie por tiempo: los segundos
 * totales. Vacío se mantiene vacío, así una serie sin cargar sigue leyéndose
 * como sin cargar.
 */
export function segundosAEnviar(valor: ValorSerie): string {
  if (valor.minutos.trim() === "" && valor.segundos.trim() === "") return "";
  return String(combinarTiempo(Number(valor.minutos) || 0, Number(valor.segundos) || 0));
}

export type EjercicioACargar = {
  id: string;
  series: number;
  tipoMedida: TipoMedida;
  sinPeso: boolean;
  alFallo: boolean;
  bajadas: string | null;
};

/** La clave del estado (y del `name` del input) de una serie, o de una de sus bajadas. */
export function claveDeSerie(ejercicioId: string, numeroSerie: number, bajada: number | null = null): string {
  return `${ejercicioId}-${bajada === null ? numeroSerie : sufijoBajada(numeroSerie, bajada)}`;
}

/** Las partes que se cargan en una serie: las bajadas de un drop set (1, 2, 3…) o la serie entera (`null`). */
export function tramosDe(ejercicio: Pick<EjercicioACargar, "bajadas">): (number | null)[] {
  return parsearBajadas(ejercicio.bajadas)?.map((_, i) => i + 1) ?? [null];
}

/**
 * Kilos de la última vez para esta serie: los de la misma serie si existió
 * (aunque haya sido sin kilos: no se inventa uno) y, si hoy hay más series, los
 * últimos que cargó. En un drop set se compara bajada con bajada, y una serie
 * normal de antes cuenta como la primera; nunca se deduce una bajada de otra.
 */
export function pesoDeLaUltimaVez(anteriores: SerieConPeso[], numeroSerie: number, bajada: number | null = null): number | null {
  const comparables = bajada === null ? anteriores : anteriores.filter((s) => (s.bajada ?? 1) === bajada);
  const misma = comparables.find((s) => s.numeroSerie === numeroSerie);
  if (misma) return misma.peso;
  return [...comparables].reverse().find((s) => s.peso !== null)?.peso ?? null;
}

/**
 * Con cuántos kilos conviene arrancar la serie. Si hoy ya hizo la anterior,
 * sigue con esos; salvo que venga repitiendo la última vez, que entonces sigue
 * ese plan. Si es la primera, lo que sugirió el profe o lo de la última vez.
 * `null` si no hay de dónde sacarlo.
 */
export function kilosSugeridos({
  ejercicio,
  valores,
  anteriores,
  delProfe = null,
  numeroSerie,
  bajada = null,
}: {
  ejercicio: Pick<EjercicioACargar, "id" | "sinPeso">;
  valores: ValoresCargados;
  anteriores: SerieConPeso[];
  delProfe?: number | null;
  numeroSerie: number;
  bajada?: number | null;
}): number | null {
  if (ejercicio.sinPeso) return null;
  const ultima = positivo(pesoDeLaUltimaVez(anteriores, numeroSerie, bajada));
  const deHoy =
    numeroSerie > 1 ? positivo(pesoDeFila(valores[claveDeSerie(ejercicio.id, numeroSerie - 1, bajada)]?.peso)) : null;
  if (deHoy !== null) {
    const vieneRepitiendo = pesoDeLaUltimaVez(anteriores, numeroSerie - 1, bajada) === deHoy;
    return vieneRepitiendo && ultima !== null ? ultima : deHoy;
  }
  if (delProfe !== null && (bajada ?? 1) === 1) return positivo(delProfe);
  return ultima;
}

/**
 * Los kilos sugeridos de TODAS las series, por clave: cada una parte de lo que
 * tiene la anterior, escrito o sugerido. Así, con 40 en la primera, las demás
 * muestran 40 aunque todavía no se haya tocado ninguna.
 */
export function kilosSugeridosDeTodas({
  ejercicio,
  valores,
  anteriores,
  delProfe = null,
}: {
  ejercicio: EjercicioACargar;
  valores: ValoresCargados;
  anteriores: SerieConPeso[];
  delProfe?: number | null;
}): Record<string, number | null> {
  const sugeridos: Record<string, number | null> = {};
  const completos = { ...valores };
  for (let n = 1; n <= ejercicio.series; n++) {
    for (const bajada of tramosDe(ejercicio)) {
      const clave = claveDeSerie(ejercicio.id, n, bajada);
      const kilos = kilosSugeridos({ ejercicio, valores: completos, anteriores, delProfe, numeroSerie: n, bajada });
      sugeridos[clave] = kilos;
      if (kilos !== null && !valores[clave]?.peso) completos[clave] = { ...(valores[clave] ?? SERIE_VACIA), peso: String(kilos) };
    }
  }
  return sugeridos;
}

const positivo = (peso: number | null) => (peso !== null && peso > 0 ? peso : null);

/** Un toque de − o +: de a 1 kg hasta 20 (mancuernas) y de a 2,5 de ahí para arriba (discos). */
export function ajustarKilos(actual: number, direccion: 1 | -1): number {
  const paso = direccion === 1 ? (actual >= 20 ? 2.5 : 1) : actual > 20 ? 2.5 : 1;
  return Math.max(0, Math.round((actual + direccion * paso) * 100) / 100);
}

/** Los kilos como los escribe la persona: con coma. */
export function kilosConComa(peso: number | string): string {
  return String(peso).replace(".", ",");
}

/**
 * Lo cargado en una serie, en una línea: "12 × 16 kg", "12 reps", "40s",
 * "10×12 → 8×10 kg". `sugeridoDe` completa los kilos que todavía no escribió.
 */
export function textoDeCarga(
  ejercicio: EjercicioACargar,
  valores: ValoresCargados,
  numeroSerie: number,
  sugeridoDe: (bajada: number | null) => number | null = () => null,
): string {
  const partes = tramosDe(ejercicio).map((bajada) => {
    const valor = valores[claveDeSerie(ejercicio.id, numeroSerie, bajada)];
    const kilos = ejercicio.sinPeso ? null : positivo(pesoDeFila(valor?.peso) ?? sugeridoDe(bajada));
    if (ejercicio.tipoMedida === "tiempo") {
      const segundos = combinarTiempo(Number(valor?.minutos) || 0, Number(valor?.segundos) || 0);
      return { cuanto: segundos > 0 ? formatearTiempo(segundos) : "", kilos, unidad: "" };
    }
    return { cuanto: valor?.repeticiones || "", kilos, unidad: valor?.repeticiones === "1" ? " rep" : " reps" };
  });

  if (partes.length > 1) {
    const conKilos = partes.filter((p) => p.kilos !== null).length;
    const unidadComun = conKilos === partes.length ? " kg" : conKilos === 0 ? " reps" : "";
    const detalle = partes.map((p) => `${p.cuanto || "–"}${p.kilos !== null ? `×${kilosConComa(p.kilos)}` : ""}`).join(" → ");
    return `${detalle}${unidadComun}`;
  }

  const [{ cuanto, kilos, unidad }] = partes;
  if (!cuanto) return kilos !== null ? `${kilosConComa(kilos)} kg` : ejercicio.alFallo ? "Al fallo" : "";
  return kilos !== null ? `${cuanto} × ${kilosConComa(kilos)} kg` : `${cuanto}${unidad}`;
}

/**
 * La clave de la carga que hoy es récord, o null: la de más kilos (la primera
 * si empatan), si supera la mejor marca. Sin marca anterior no hay récord, igual
 * que en `recordsPorSesion`.
 */
export function claveRecordDeHoy(ejercicio: EjercicioACargar, valores: ValoresCargados, mejorPeso: number | null): string | null {
  if (mejorPeso === null || ejercicio.sinPeso) return null;
  let maximo = mejorPeso;
  let record: string | null = null;
  for (let n = 1; n <= ejercicio.series; n++) {
    for (const bajada of tramosDe(ejercicio)) {
      const clave = claveDeSerie(ejercicio.id, n, bajada);
      const peso = pesoDeFila(valores[clave]?.peso);
      if (peso !== null && peso > maximo) {
        maximo = peso;
        record = clave;
      }
    }
  }
  return record;
}

/** Al fallo no hay número que copiar: hasta que no escribe cuántas hizo, la serie está sin cargar. */
export function faltaCargar(ejercicio: EjercicioACargar, valores: ValoresCargados, numeroSerie: number): boolean {
  return tramosDe(ejercicio).some((bajada) => {
    const valor = valores[claveDeSerie(ejercicio.id, numeroSerie, bajada)];
    return ejercicio.tipoMedida === "tiempo"
      ? combinarTiempo(Number(valor?.minutos) || 0, Number(valor?.segundos) || 0) === 0
      : !(Number(valor?.repeticiones) > 0);
  });
}
