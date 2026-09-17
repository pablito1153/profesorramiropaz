/**
 * Estilo con el gradiente radial de marca (crimson) para las tarjetas de
 * bloque de entrenamiento: la posición horizontal avanza de forma lineal de
 * 0% en el primer bloque a 100% en el último, como para simbolizar el
 * avance dentro de la rutina (bloque 1 de 4 → gradiente bien a la
 * izquierda, bloque 4 de 4 → bien a la derecha). Con un solo bloque queda
 * centrado.
 *
 * Es un `style` inline y no una clase de Tailwind a propósito: Tailwind
 * genera CSS escaneando el código en build-time en busca de strings
 * literales completos, y acá la posición se calcula en tiempo real
 * (`indice`/`total` no se conocen de antemano) — un `bg-[...]` armado con
 * un template string en runtime no aparece en ese escaneo y no genera
 * ninguna regla.
 *
 * `indice`/`total` son los del array YA filtrado que se está por mapear
 * (ej. `plan.filter(...).map((bloque, indice, arr) => ...)`, pasando
 * `arr.length` como `total`): así el 100% cae en el último bloque
 * realmente visible, no en la posición dentro de la lista completa.
 *
 * El radio es un tamaño fijo en píxeles (no un porcentaje, que en CSS se
 * mide contra la distancia al punto más lejano de la propia tarjeta): con
 * varios bloques el paso entre uno y el siguiente es chico (7 bloques ≈ 14%
 * cada uno) y un brillo que se estira con el ancho de la tarjeta queda tan
 * difuso que dos posiciones vecinas se ven iguales. Con un radio fijo el
 * brillo mismo no cambia de tamaño, así que la posición se nota.
 *
 * `colorRgb` en formato "R G B" (espacios, sin comas — sintaxis moderna de
 * `rgb()`), para poder pisar la marca en algún rincón puntual: hoy lo usa
 * todo lo que vive dentro de Historial (ver `RGB_CELESTE` abajo), que tiene
 * su propia paleta (`--color-celeste` en globals.css).
 */
export function estiloGradienteTarjeta(
  indice: number,
  total: number,
  colorRgb = "201 23 37",
): { backgroundImage: string } {
  const x = total > 1 ? Math.round((indice / (total - 1)) * 100) : 50;
  return { backgroundImage: `radial-gradient(circle 150px at ${x}% 50%, rgb(${colorRgb} / 30%), transparent)` };
}

/** Equivalente en rgb de `--color-celeste` (globals.css), para pasarle `colorRgb` a `estiloGradienteTarjeta` desde cualquier bloque de Historial. */
export const RGB_CELESTE = "58 124 165";

/**
 * Mismo lenguaje visual que `estiloGradienteTarjeta` (glow radial de marca en
 * una esquina), para las tarjetas de receta de Nutrición: acá no hay un
 * "avance" que marcar como en los bloques de una rutina, así que el brillo
 * queda fijo en el borde derecho en vez de variar con la posición en la
 * lista. Verde (`--color-verde` en rgb) y no crimson: paleta propia de
 * Nutrición, no la de Entrenamientos.
 */
export const GRADIENTE_TARJETA_RECETA: { backgroundImage: string } = {
  backgroundImage: "radial-gradient(circle 150px at 100% 50%, rgb(63 107 76 / 30%), transparent)",
};
