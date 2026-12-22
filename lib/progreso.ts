/**
 * Progreso del alumno a partir de lo que registró: mejores marcas, récords
 * logrados en cada sesión y el resumen de un día. Módulo puro (sin React ni
 * Supabase): lo usan la pantalla de entrenamiento, el día completado y el
 * historial, y es lo que tiene tests.
 *
 * Desde el 2026-09-24 un kilo vacío es `null` ("no cargado"), no 0: ver la
 * migración `20260924180000_peso_serie_opcional.sql`. Todo acá ignora los
 * `null` en vez de tratarlos como cero, para que un kilo sin cargar no
 * aparezca como un peso levantado.
 */

import { leerDecimal } from "./numero";
import { normalizarTexto } from "./texto";

/** `bajada`: en un drop set, a qué bajada de la serie corresponde (1, 2…); null o ausente en una serie normal. */
export type SerieConPeso = { numeroSerie: number; bajada?: number | null; peso: number | null; repeticiones: number };

/** Las columnas de `sesion_series` que leen todas las consultas de lo registrado. */
export const COLUMNAS_SESION_SERIES = "numero_serie, bajada, peso, repeticiones";

export type FilaSesionSerie = {
  numero_serie: number;
  bajada?: number | null;
  peso: number | string | null;
  repeticiones: number;
};

/** Una fila de `sesion_series` como serie registrada. */
export function serieDeFila(fila: FilaSesionSerie): { numeroSerie: number; bajada: number | null; peso: number | null; repeticiones: number } {
  return { numeroSerie: fila.numero_serie, bajada: fila.bajada ?? null, peso: pesoDeFila(fila.peso), repeticiones: fila.repeticiones };
}

/** Las filas de un ejercicio, en orden de lectura (serie y, adentro, bajada). */
export function seriesDeFilas(filas: FilaSesionSerie[] | null | undefined) {
  return (filas ?? [])
    .map(serieDeFila)
    .sort((a, b) => a.numeroSerie - b.numeroSerie || (a.bajada ?? 0) - (b.bajada ?? 0));
}

/**
 * El peso que viene de la base (numeric → string en PostgREST) o de un input,
 * con coma o con punto ("62,5" y "62.5" son lo mismo). Vacío o inválido es `null`.
 */
export function pesoDeFila(valor: unknown): number | null {
  const n = typeof valor === "number" ? valor : leerDecimal(valor);
  return n !== null && Number.isFinite(n) && n >= 0 ? n : null;
}

/** El peso más alto cargado en estas series, o `null` si no cargó ninguno (o sólo ceros). */
export function mejorPeso(series: SerieConPeso[]): number | null {
  const pesos = series.map((s) => s.peso).filter((p): p is number => p !== null && p > 0);
  return pesos.length > 0 ? Math.max(...pesos) : null;
}

/**
 * Mientras entrena: cuál serie de hoy marcar como récord, o `null` si ninguna.
 * Se marca UNA sola: la de más kilos, si supera el mejor peso histórico. Si
 * varias empatan en ese máximo, la primera (ahí fue donde lo logró). Sin
 * marca anterior no hay récord, igual que en `recordsPorSesion`.
 */
export function serieRecordDeHoy(series: SerieConPeso[], mejorHistorico: number | null): number | null {
  if (mejorHistorico === null) return null;
  let record: SerieConPeso | null = null;
  for (const s of series) {
    if (s.peso !== null && s.peso > mejorHistorico && (record === null || s.peso > (record.peso ?? 0))) record = s;
  }
  return record?.numeroSerie ?? null;
}

/** "62,5 kg", o "—" si no hay peso cargado. */
export function formatearPeso(peso: number | null): string {
  if (peso === null) return "—";
  return `${String(peso).replace(".", ",")} kg`;
}

type EjercicioDeSesion = { ejercicioId: string; series: SerieConPeso[] };
type SesionParaRecords<K> = { clave: K; ejercicios: EjercicioDeSesion[] };

/**
 * Qué ejercicios fueron récord personal en cada sesión. `sesiones` tiene que
 * venir ordenada de la más vieja a la más nueva. Es récord cuando el mejor
 * peso de ese día supera al mejor peso de TODAS las sesiones anteriores de
 * ese ejercicio. La primera vez que se hace un ejercicio no cuenta: si no,
 * cada alumno nuevo tendría todo lleno de "récords".
 */
export function recordsPorSesion<K>(sesiones: SesionParaRecords<K>[]): Map<K, Set<string>> {
  const mejorHastaAhora = new Map<string, number>();
  const records = new Map<K, Set<string>>();

  for (const sesion of sesiones) {
    const delDia = new Set<string>();
    // Primero se decide con el mejor ANTERIOR y recién después se actualiza,
    // así dos filas del mismo ejercicio en una sesión no se comparan entre sí.
    const mejoresDelDia = new Map<string, number>();
    for (const ejercicio of sesion.ejercicios) {
      const mejor = mejorPeso(ejercicio.series);
      if (mejor === null) continue;
      mejoresDelDia.set(ejercicio.ejercicioId, Math.max(mejor, mejoresDelDia.get(ejercicio.ejercicioId) ?? 0));
    }
    for (const [ejercicioId, mejor] of mejoresDelDia) {
      const anterior = mejorHastaAhora.get(ejercicioId);
      if (anterior !== undefined && mejor > anterior) delDia.add(ejercicioId);
      mejorHastaAhora.set(ejercicioId, Math.max(mejor, anterior ?? 0));
    }
    records.set(sesion.clave, delDia);
  }

  return records;
}

type EjercicioParaResumen = EjercicioDeSesion & {
  nombre: string;
  rpe: number | null;
  /** Por tiempo, las "repeticiones" son segundos: no suman al volumen. */
  tipoMedida: "repeticiones" | "tiempo";
};

export type ResumenSesion = {
  series: number;
  ejercicios: number;
  /** Suma de kilos × repeticiones de las series con peso cargado. 0 si no cargó ningún kilo. */
  volumenKg: number;
  /** Cuántas series tienen el peso cargado (para no mostrar un volumen engañoso). */
  seriesConPeso: number;
  /** Nombres de los ejercicios que fueron récord ese día. */
  records: string[];
  /** Promedio de los esfuerzos que el alumno SÍ marcó, redondeado a 1 decimal; null si no marcó ninguno. */
  rpePromedio: number | null;
};

export function resumenSesion(ejercicios: EjercicioParaResumen[], records: Set<string>): ResumenSesion {
  let series = 0;
  let seriesConPeso = 0;
  let volumenKg = 0;
  for (const ejercicio of ejercicios) {
    // Las bajadas de un drop set son UNA serie (mismo numeroSerie), pero cada
    // una suma su volumen.
    const todas = new Set<number>();
    const conPeso = new Set<number>();
    for (const serie of ejercicio.series) {
      todas.add(serie.numeroSerie);
      if (serie.peso !== null && serie.peso > 0) {
        conPeso.add(serie.numeroSerie);
        if (ejercicio.tipoMedida === "repeticiones") volumenKg += serie.peso * serie.repeticiones;
      }
    }
    series += todas.size;
    seriesConPeso += conPeso.size;
  }

  const rpes = ejercicios.map((e) => e.rpe).filter((r): r is number => r !== null);
  const nombresRecord = [...new Set(ejercicios.filter((e) => records.has(e.ejercicioId)).map((e) => e.nombre))];

  return {
    series,
    ejercicios: ejercicios.length,
    volumenKg: Math.round(volumenKg),
    seriesConPeso,
    records: nombresRecord,
    rpePromedio: rpes.length > 0 ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null,
  };
}

/** "1.250 kg", con separador de miles. */
export function formatearVolumen(kg: number): string {
  return `${kg.toLocaleString("es-AR")} kg`;
}

type SesionDeHistorial = { fecha: string; series: SerieConPeso[] };
type EjercicioDeHistorial = { ejercicioId: string; nombre: string; sesiones: SesionDeHistorial[] };

export type MarcaEjercicio = {
  ejercicioId: string;
  nombre: string;
  mejorPeso: number;
  /** Primer día en que llegó a su mejor peso. */
  fechaMejor: string;
  /** Última vez que lo entrenó con kilos cargados, y su mejor peso ese día. */
  ultimaFecha: string;
  ultimoPeso: number;
  /** Cuántas veces lo entrenó con kilos cargados. */
  veces: number;
  /** Cuántos kilos subió desde la primera vez que lo cargó. */
  mejora?: number;
};

/**
 * "Mis récords": la mejor marca de cada ejercicio en el que alguna vez cargó
 * kilos, cuándo la logró y cómo le fue la última vez. Los ejercicios sin
 * ningún kilo cargado no aparecen (no hay marca que mostrar). Ordenados por
 * lo último que entrenó.
 */
export function marcasPorEjercicio(historial: EjercicioDeHistorial[]): MarcaEjercicio[] {
  const marcas: MarcaEjercicio[] = [];
  for (const ejercicio of historial) {
    // Llegan de la más reciente a la más vieja y la fecha no tiene hora: se
    // invierten antes de ordenar para que, con dos sesiones el mismo día, la
    // última del arreglo siga siendo la más nueva (el sort es estable).
    const conPeso = [...ejercicio.sesiones]
      .reverse()
      .map((sesion) => ({ fecha: sesion.fecha, mejor: mejorPeso(sesion.series) }))
      .filter((s): s is { fecha: string; mejor: number } => s.mejor !== null)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    if (conPeso.length === 0) continue;

    const mejor = Math.max(...conPeso.map((s) => s.mejor));
    const primeraVezMejor = conPeso.find((s) => s.mejor === mejor)!;
    const ultima = conPeso[conPeso.length - 1];
    marcas.push({
      ejercicioId: ejercicio.ejercicioId,
      nombre: ejercicio.nombre,
      mejorPeso: mejor,
      fechaMejor: primeraVezMejor.fecha,
      ultimaFecha: ultima.fecha,
      ultimoPeso: ultima.mejor,
      veces: conPeso.length,
      mejora: mejor - conPeso[0].mejor,
    });
  }
  return marcas.sort((a, b) => b.ultimaFecha.localeCompare(a.ultimaFecha) || a.nombre.localeCompare(b.nombre));
}

/** Cuántas marcas muestra "Mis récords" cuando no se busca nada. */
export const MEJORES_MARCAS = 5;

/**
 * Lo que muestra "Mis récords": sin búsqueda, las `tope` con más kilos (por
 * defecto `MEJORES_MARCAS`; "Ver todos" pasa `Infinity`); buscando, todos los ejercicios cuyo nombre tiene cada palabra
 * escrita (sin importar mayúsculas ni tildes: "sent" trae todas las
 * sentadillas). En los dos casos, de más kilos a menos; si empatan, primero
 * la marca más reciente.
 */
export function buscarMarcas(marcas: MarcaEjercicio[], busqueda: string, tope = MEJORES_MARCAS): MarcaEjercicio[] {
  const palabras = normalizarTexto(busqueda).split(/\s+/).filter(Boolean);
  const ordenadas = [...marcas].sort(
    (a, b) => b.mejorPeso - a.mejorPeso || b.fechaMejor.localeCompare(a.fechaMejor) || a.nombre.localeCompare(b.nombre),
  );
  if (palabras.length === 0) return ordenadas.slice(0, tope);
  return ordenadas.filter((marca) => {
    const nombre = normalizarTexto(marca.nombre);
    return palabras.every((palabra) => nombre.includes(palabra));
  });
}
