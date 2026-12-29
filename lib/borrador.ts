import type { BloqueBorradorPayload } from "./rutina-admin";
import { esModalidad, normalizarConfig, type ConfigModalidad } from "./bloques-cronometrados";
import { parsearDescanso } from "./descanso";
import { parsearBajadasPayload } from "./drop-set";
import {
  parsearProgresionSemanal,
  parsearTipoMedida,
  parsearUnidadTiempo,
  repeticionesValidas,
  sanearRepeticiones,
  seriesCoincideConRepeticiones,
  type TipoMedida,
  type UnidadTiempo,
} from "./repeticiones";

/**
 * `unidadTiempo` y `alFallo` se leen con default en vez de exigirse: un
 * cliente con el bundle viejo todavía abierto manda el borrador sin ellos, y
 * ese guardado tiene que seguir funcionando igual que antes en vez de
 * rebotar entero.
 */
function unidadTiempoODefault(valor: unknown): UnidadTiempo | null {
  if (valor === undefined || valor === null) return "segundos";
  return parsearUnidadTiempo(valor);
}

function booleanoODefault(valor: unknown): boolean | null {
  if (valor === undefined || valor === null) return false;
  return typeof valor === "boolean" ? valor : null;
}

/** Un entero, o null si no vino. `undefined` si vino algo que no es un entero (borrador mal formado). */
function enteroONulo(valor: unknown): number | null | undefined {
  if (valor === undefined || valor === null) return null;
  return typeof valor === "number" && Number.isInteger(valor) ? valor : undefined;
}

/**
 * Modalidad del bloque con default "normal": un borrador de un bundle viejo
 * no la manda. Sólo se revisa la forma; los rangos (duración, vueltas) los
 * valida el RPC con mensajes para mostrar, igual que las series.
 */
export function parsearConfigModalidad(b: Record<string, unknown>): ConfigModalidad | null {
  const modalidad = b.modalidad === undefined || b.modalidad === null ? "normal" : b.modalidad;
  if (!esModalidad(modalidad)) return null;
  const duracionSegundos = enteroONulo(b.duracionSegundos);
  const vueltas = enteroONulo(b.vueltas);
  if (duracionSegundos === undefined || vueltas === undefined) return null;
  return normalizarConfig({ modalidad, duracionSegundos, vueltas });
}

/**
 * Validación de lo que manda el editor de bloques. Vive acá y no en un
 * `"use server"` porque de esos archivos sólo se pueden exportar funciones
 * async: la comparten el guardado del día de un alumno y el de las plantillas,
 * que mandan exactamente la misma forma serializada (ver `serializarBorrador`).
 *
 * Todo lo que llega del cliente es sospechoso: se revisa tipo por tipo y ante
 * cualquier cosa rara se devuelve `null` en vez de intentar arreglarlo.
 */
export function parsearBorrador(crudo: string): BloqueBorradorPayload[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  if (!Array.isArray(datos)) return null;

  const bloques: BloqueBorradorPayload[] = [];
  for (const bloque of datos) {
    if (typeof bloque !== "object" || bloque === null) return null;
    const b = bloque as Record<string, unknown>;
    if (b.id !== null && typeof b.id !== "string") return null;
    if (typeof b.nombre !== "string") return null;
    if (!Array.isArray(b.ejercicios)) return null;
    const config = parsearConfigModalidad(b);
    if (!config) return null;

    const ejercicios: BloqueBorradorPayload["ejercicios"] = [];
    for (const ejercicio of b.ejercicios) {
      if (typeof ejercicio !== "object" || ejercicio === null) return null;
      const e = ejercicio as Record<string, unknown>;
      if (e.id !== null && typeof e.id !== "string") return null;
      if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
      const series = Number(e.series);
      const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
      if (!Number.isInteger(series) || series <= 0) return null;
      if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
      if (e.observaciones !== null && typeof e.observaciones !== "string") return null;
      const tipoMedida = parsearTipoMedida(e.tipoMedida);
      if (!tipoMedida) return null;
      const unidadTiempo = unidadTiempoODefault(e.unidadTiempo);
      if (!unidadTiempo) return null;
      const alFallo = booleanoODefault(e.alFallo);
      if (alFallo === null) return null;
      if (typeof e.porLado !== "boolean") return null;
      if (typeof e.sinPeso !== "boolean") return null;
      if (typeof e.agrupadoConAnterior !== "boolean") return null;
      if (e.seguidoConAnterior !== undefined && typeof e.seguidoConAnterior !== "boolean") return null;
      const descansoSegundos = parsearDescanso(e.descansoSegundos);
      if (descansoSegundos === "invalido") return null;
      const progresionSemanal = parsearProgresionSemanal(e.progresionSemanal);
      if (progresionSemanal === "invalido") return null;
      const bajadas = parsearBajadasPayload(e.bajadas);
      if (bajadas === "invalido") return null;

      ejercicios.push({
        id: (e.id as string | null) ?? null,
        ejercicioId: e.ejercicioId,
        series,
        repeticiones,
        observaciones: (e.observaciones as string | null) ?? null,
        porLado: e.porLado,
        tipoMedida,
        unidadTiempo,
        sinPeso: e.sinPeso,
        alFallo,
        agrupadoConAnterior: e.agrupadoConAnterior,
        seguidoConAnterior: e.seguidoConAnterior,
        // undefined (no vino) viaja como clave ausente y el RPC conserva lo guardado.
        descansoSegundos,
        progresionSemanal,
        bajadas,
      });
    }

    bloques.push({ id: (b.id as string | null) ?? null, nombre: b.nombre, ...config, ejercicios });
  }
  return bloques;
}

export type EjercicioPlantillaParseado = {
  ejercicioId: string;
  series: number;
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
  agrupadoConAnterior: boolean;
  /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
  seguidoConAnterior?: boolean;
  descansoSegundos: number | null;
  bajadas: string | null;
};

/** Valida la lista de ejercicios de un bloque que se quiere guardar como plantilla. */
export function parsearEjerciciosPlantilla(crudo: string): EjercicioPlantillaParseado[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  if (!Array.isArray(datos)) return null;

  const ejercicios: EjercicioPlantillaParseado[] = [];
  for (const item of datos) {
    if (typeof item !== "object" || item === null) return null;
    const e = item as Record<string, unknown>;
    if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
    const series = Number(e.series);
    const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
    if (!Number.isInteger(series) || series <= 0) return null;
    if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
    if (e.observaciones !== null && typeof e.observaciones !== "string") return null;
    const tipoMedida = parsearTipoMedida(e.tipoMedida);
    if (!tipoMedida) return null;
    const unidadTiempo = unidadTiempoODefault(e.unidadTiempo);
    if (!unidadTiempo) return null;
    const alFallo = booleanoODefault(e.alFallo);
    if (alFallo === null) return null;
    if (typeof e.porLado !== "boolean") return null;
    if (typeof e.sinPeso !== "boolean") return null;
    if (typeof e.agrupadoConAnterior !== "boolean") return null;
    if (e.seguidoConAnterior !== undefined && typeof e.seguidoConAnterior !== "boolean") return null;
    const descansoSegundos = parsearDescanso(e.descansoSegundos);
    if (descansoSegundos === "invalido") return null;
    const bajadas = parsearBajadasPayload(e.bajadas);
    if (bajadas === "invalido") return null;
    ejercicios.push({
      ejercicioId: e.ejercicioId,
      series,
      repeticiones,
      observaciones: (e.observaciones as string | null) ?? null,
      porLado: e.porLado,
      tipoMedida,
      unidadTiempo,
      sinPeso: e.sinPeso,
      alFallo,
      agrupadoConAnterior: e.agrupadoConAnterior,
      seguidoConAnterior: e.seguidoConAnterior ?? false,
      // Una plantilla siempre crea filas nuevas: si no vino, es el de siempre.
      descansoSegundos: descansoSegundos ?? null,
      bajadas: bajadas ?? null,
    });
  }
  return ejercicios;
}

/** Los bloques del payload en la forma que esperan las plantillas: sin ids, con observaciones. */
export function bloquesParaPlantilla(bloques: BloqueBorradorPayload[]) {
  return bloques.map((b) => ({
    nombre: b.nombre,
    modalidad: b.modalidad,
    duracionSegundos: b.duracionSegundos,
    vueltas: b.vueltas,
    ejercicios: b.ejercicios.map((e) => ({
      ejercicioId: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      observaciones: e.observaciones,
      porLado: e.porLado,
      tipoMedida: e.tipoMedida,
      unidadTiempo: e.unidadTiempo,
      sinPeso: e.sinPeso,
      alFallo: e.alFallo,
      agrupadoConAnterior: e.agrupadoConAnterior,
      seguidoConAnterior: e.seguidoConAnterior ?? false,
      descansoSegundos: e.descansoSegundos ?? null,
      bajadas: e.bajadas ?? null,
    })),
  }));
}
