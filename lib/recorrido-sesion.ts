/**
 * El recorrido del día mientras se entrena: qué ejercicio o serie sigue y
 * cuándo corresponde descansar. Módulo puro: sólo mira el plan y las series
 * marcadas como hechas.
 */

import { agruparEnCorridas, cantidadDeVueltas } from "./agrupamiento";
import { esCronometrada, type Modalidad } from "./bloques-cronometrados";
import { descansoEfectivo } from "./descanso";
import { claveDeSerie, type ValoresCargados } from "./registro-serie";

type Ejercicio = { id: string; series: number; agrupadoConAnterior: boolean; descansoSegundos: number | null };
type Bloque<E> = { id: string; modalidad: Modalidad; ejercicios: E[] };

/** Lo que se hace de una sentada: un ejercicio, una biserie o un AMRAP/EMOM entero. */
export type Unidad<E> = { id: string; bloqueId: string; tipo: "series" | "reloj"; ejercicios: E[] };

export function unidadesDe<E extends Ejercicio>(bloques: Bloque<E>[]): Unidad<E>[] {
  return bloques.flatMap((bloque): Unidad<E>[] => {
    if (bloque.ejercicios.length === 0) return [];
    if (esCronometrada(bloque.modalidad)) return [{ id: bloque.id, bloqueId: bloque.id, tipo: "reloj", ejercicios: bloque.ejercicios }];
    return agruparEnCorridas(bloque.ejercicios).map((ejercicios) => ({ id: ejercicios[0].id, bloqueId: bloque.id, tipo: "series", ejercicios }));
  });
}

type ConSeries = Pick<Ejercicio, "id" | "series">;

export function serieHecha(ejercicioId: string, numeroSerie: number, valores: ValoresCargados): boolean {
  return Boolean(valores[claveDeSerie(ejercicioId, numeroSerie)]?.completa);
}

export function seriesHechas(ejercicio: ConSeries, valores: ValoresCargados): number {
  let hechas = 0;
  for (let n = 1; n <= ejercicio.series; n++) if (serieHecha(ejercicio.id, n, valores)) hechas++;
  return hechas;
}

/** Todas las series marcadas como hechas. */
export function ejercicioHecho(ejercicio: ConSeries, valores: ValoresCargados): boolean {
  return seriesHechas(ejercicio, valores) === ejercicio.series;
}

/** La primera serie sin marcar, o null si están todas. */
export function serieQueSigue(ejercicio: ConSeries, valores: ValoresCargados): number | null {
  for (let n = 1; n <= ejercicio.series; n++) if (!serieHecha(ejercicio.id, n, valores)) return n;
  return null;
}

/**
 * El ejercicio que sigue en una biserie: se alternan, así que va el que tenga
 * la vuelta más atrasada (a igual vuelta, el primero). Null si no falta nada.
 */
export function ejercicioQueSigue<E extends ConSeries>(ejercicios: E[], valores: ValoresCargados): E | null {
  let elegido: E | null = null;
  let vuelta = Infinity;
  for (const ejercicio of ejercicios) {
    const serie = serieQueSigue(ejercicio, valores);
    if (serie !== null && serie < vuelta) {
      elegido = ejercicio;
      vuelta = serie;
    }
  }
  return elegido;
}

/** Una vuelta del grupo: los ejercicios que la hacen, con la letra que tienen en el grupo (A, B, C). */
export type Vuelta<E> = { numero: number; pasos: { ejercicio: E; letra: string }[]; hecha: boolean };

/** El grupo contado como se entrena: vuelta por vuelta. El que tiene menos series no aparece en las últimas. */
export function vueltasDe<E extends ConSeries>(ejercicios: E[], valores: ValoresCargados): Vuelta<E>[] {
  return Array.from({ length: cantidadDeVueltas(ejercicios) }, (_, i) => {
    const numero = i + 1;
    const pasos = ejercicios
      .map((ejercicio, orden) => ({ ejercicio, letra: String.fromCharCode(65 + orden) }))
      .filter(({ ejercicio }) => ejercicio.series >= numero);
    return { numero, pasos, hecha: pasos.every(({ ejercicio }) => serieHecha(ejercicio.id, numero, valores)) };
  });
}

/** Lo que se descansa entre vuelta y vuelta: el descanso más largo que haya puesto el profe en el grupo, o el de siempre. */
export function descansoEntreVueltas(ejercicios: Pick<Ejercicio, "descansoSegundos">[]): number {
  const puestos = ejercicios.map((e) => e.descansoSegundos).filter((d): d is number => d !== null);
  return descansoEfectivo(puestos.length > 0 ? Math.max(...puestos) : null);
}

/**
 * Los segundos de descanso después de marcar esa serie, o null si todavía no
 * toca: en una biserie se pasa derecho al otro ejercicio y se descansa recién
 * al cerrar la vuelta. `valores` ya tiene la serie marcada.
 */
export function descansoAlMarcar(
  ejercicios: Pick<Ejercicio, "id" | "series" | "descansoSegundos">[],
  numeroSerie: number,
  valores: ValoresCargados,
): number | null {
  const vueltaCerrada = ejercicios.every((e) => numeroSerie > e.series || serieHecha(e.id, numeroSerie, valores));
  return vueltaCerrada ? descansoEntreVueltas(ejercicios) : null;
}

/** La próxima unidad sin terminar después de `desdeId`; si no queda ninguna adelante, la primera que haya quedado atrás. */
export function unidadQueSigue<E>(unidades: Unidad<E>[], desdeId: string | null, hecha: (unidad: Unidad<E>) => boolean): Unidad<E> | null {
  const desde = unidades.findIndex((u) => u.id === desdeId);
  return (
    unidades.slice(desde + 1).find((u) => !hecha(u)) ??
    unidades.slice(0, Math.max(0, desde)).find((u) => !hecha(u)) ??
    null
  );
}
