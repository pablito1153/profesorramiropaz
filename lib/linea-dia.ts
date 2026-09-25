/**
 * La línea del día en "Mis comidas": una fila por comida, unidas por tramos.
 * El tramo entre dos filas se pinta cuando las dos están planificadas, así la
 * línea se va completando a medida que se arma el día.
 *
 * `planificadas[i]` dice si la fila i tiene algo; devuelve un valor por tramo
 * (entre la fila i y la i+1).
 */
export function tramosCompletos(planificadas: boolean[]): boolean[] {
  return planificadas.slice(1).map((siguiente, i) => planificadas[i] && siguiente);
}

/**
 * Color de cada momento del día: un solo degradé que sigue la hora (ámbar de
 * amanecer → lima → el verde de Nutrición al mediodía → turquesa → azul
 * noche), no cinco colores sueltos. Un momento nuevo que agregue el admin
 * cae en el verde de la sección.
 */
export const COLOR_MOMENTO_POR_DEFECTO = "#9ddcad";
const COLORES_MOMENTO: Record<string, string> = {
  desayuno: "#f2b866",
  colacion: "#c6d97a",
  almuerzo: COLOR_MOMENTO_POR_DEFECTO,
  merienda: "#72cbc3",
  cena: "#8ea4ee",
};

export function colorDelMomento(slug: string): string {
  return COLORES_MOMENTO[slug] ?? COLOR_MOMENTO_POR_DEFECTO;
}

/** Punto medio entre dos colores "#rrggbb": donde se juntan las dos mitades de un tramo. */
export function mezclarColores(a: string, b: string): string {
  const canal = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round((canal(a, i) + canal(b, i)) / 2).toString(16).padStart(2, "0"))
    .join("")}`;
}
