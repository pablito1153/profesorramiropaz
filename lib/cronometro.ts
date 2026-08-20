/**
 * La cuenta de un cronómetro, en funciones puras sobre timestamps.
 *
 * El tiempo transcurrido es siempre la diferencia contra `Date.now()` y nunca
 * la suma de los ticks que llegaron a correr: si el alumno bloquea el teléfono
 * o se va a otra app, el navegador frena los timers, y un cronómetro que suma
 * ticks vuelve atrasado justo cuando el alumno necesita saber cuánto aguantó.
 *
 * No es server-only ni tiene nada de React a propósito: lo usa el modal del
 * alumno, pero se puede probar sin montar nada.
 */

import { aSegundos, repeticionesDeLaSerie, type UnidadTiempo } from "./repeticiones";

const MS_POR_SEGUNDO = 1000;
const SEGUNDOS_POR_MINUTO = 60;

/**
 * Un cronómetro que se puede pausar: lo que ya corrió en los tramos anteriores
 * más el arranque del tramo actual. `arranqueMs` en null significa pausado.
 */
export type Cronometro = { acumuladoMs: number; arranqueMs: number | null };

/** Parado en cero, sin haber arrancado nunca. */
export const CRONOMETRO_INICIAL: Cronometro = { acumuladoMs: 0, arranqueMs: null };

/** Milisegundos corridos hasta `ahoraMs`, contando el tramo en curso si lo hay. */
function transcurridoEnMs(cronometro: Cronometro, ahoraMs: number): number {
  const tramoActual = cronometro.arranqueMs === null ? 0 : ahoraMs - cronometro.arranqueMs;
  return Math.max(0, cronometro.acumuladoMs + tramoActual);
}

/** Lo corrido en segundos, redondeado para abajo: el segundo se cumple recién a los 1000ms. */
export function transcurridoEnSegundos(cronometro: Cronometro, ahoraMs: number): number {
  return Math.floor(transcurridoEnMs(cronometro, ahoraMs) / MS_POR_SEGUNDO);
}

/**
 * Lo que falta para llegar al objetivo, redondeado para arriba y sin bajar de
 * cero: mientras quede aunque sea un resto de segundo el reloj no puede
 * mostrar 0, y una vez cumplido no sigue en negativo.
 */
export function restanteEnSegundos(cronometro: Cronometro, objetivoSegundos: number, ahoraMs: number): number {
  const restanteMs = objetivoSegundos * MS_POR_SEGUNDO - transcurridoEnMs(cronometro, ahoraMs);
  return Math.max(0, Math.ceil(restanteMs / MS_POR_SEGUNDO));
}

/** Corta el tramo en curso y lo guarda. Pausar algo ya pausado no cambia nada. */
export function pausar(cronometro: Cronometro, ahoraMs: number): Cronometro {
  if (cronometro.arranqueMs === null) return cronometro;
  return { acumuladoMs: transcurridoEnMs(cronometro, ahoraMs), arranqueMs: null };
}

/** Abre un tramo nuevo desde `ahoraMs`, conservando lo que ya había corrido. */
export function reanudar(cronometro: Cronometro, ahoraMs: number): Cronometro {
  if (cronometro.arranqueMs !== null) return cronometro;
  return { acumuladoMs: cronometro.acumuladoMs, arranqueMs: ahoraMs };
}

/**
 * "M:SS", siempre con los dos dígitos de segundos. `formatearTiempo` abajo del
 * minuto dice "45s", que se lee mejor en el plan pero no sirve en un reloj
 * corriendo: los dígitos cambiarían de forma al cruzar el minuto.
 */
export function formatearReloj(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  const minutos = Math.floor(total / SEGUNDOS_POR_MINUTO);
  return `${minutos}:${String(total % SEGUNDOS_POR_MINUTO).padStart(2, "0")}`;
}

/**
 * Qué duración corresponde cargar en la serie. Si el objetivo se cumplió vale
 * el objetivo y no lo que marcó el reloj: el último tick puede caer unas
 * décimas más tarde y el alumno hizo los 45 planificados, no 46. Si frenó
 * antes —o el ejercicio es al fallo y no hay objetivo— vale lo que hizo.
 */
export function segundosParaCargar(objetivoSegundos: number | null, transcurridoSegundos: number): number {
  if (objetivoSegundos !== null && transcurridoSegundos >= objetivoSegundos) return objetivoSegundos;
  return transcurridoSegundos;
}

/**
 * El objetivo de una serie puntual en segundos, o null si no hay a dónde
 * contar: al fallo el objetivo justamente no es un número, y un plan en cero
 * tampoco da una cuenta regresiva. En los dos casos el cronómetro cuenta para
 * arriba en vez de para abajo.
 */
export function objetivoDeLaSerieEnSegundos(
  ejercicio: { repeticiones: string; unidadTiempo: UnidadTiempo; alFallo: boolean },
  numeroSerie: number,
): number | null {
  if (ejercicio.alFallo) return null;
  const segundos = aSegundos(repeticionesDeLaSerie(ejercicio.repeticiones, numeroSerie), ejercicio.unidadTiempo);
  return segundos > 0 ? segundos : null;
}
