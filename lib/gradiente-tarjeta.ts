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
 */
export function estiloGradienteTarjeta(indice: number, total: number): { backgroundImage: string } {
  const x = total > 1 ? Math.round((indice / (total - 1)) * 100) : 50;
  return { backgroundImage: `radial-gradient(circle 150px at ${x}% 50%, rgb(201 23 37 / 30%), transparent)` };
}
