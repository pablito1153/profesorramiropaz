/**
 * Decisiones visuales de los relojes (AMRAP/EMOM, cronómetro de una serie,
 * descanso), separadas de los componentes para poder probarlas sin DOM.
 */

/**
 * Cómo se pinta un reloj según el momento:
 * - `base`: corriendo o en la cuenta regresiva, con el color de su pantalla.
 * - `urgente`: los últimos 3 segundos del tramo que importa.
 * - `pausa`: apagado, para que se note de lejos que el tiempo no corre.
 * - `listo`: terminado, en el verde de "hecho" de toda la app.
 */
export type TonoReloj = "base" | "urgente" | "pausa" | "listo";

export function tonoDelReloj({
  fase,
  pausado,
  segundosRestantes,
}: {
  fase: "cuenta" | "corriendo" | "terminado";
  pausado: boolean;
  /** Segundos que quedan del tramo que se está mostrando (redondeados para arriba). */
  segundosRestantes: number;
}): TonoReloj {
  if (fase === "terminado") return "listo";
  if (pausado) return "pausa";
  if (fase === "corriendo" && segundosRestantes >= 1 && segundosRestantes <= 3) return "urgente";
  return "base";
}

/** Qué parte del anillo queda llena: lo que falta sobre el total, entre 0 y 1. */
export function fraccionRestante(restanteMs: number, totalMs: number): number {
  if (totalMs <= 0) return 0;
  return Math.min(1, Math.max(0, restanteMs / totalMs));
}
