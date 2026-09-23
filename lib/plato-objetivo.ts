/**
 * Cómo se reparte el plato en cada objetivo de Nutrición. Fijo por slug, igual
 * que las fotos de las tarjetas de objetivo: los objetivos son datos de
 * semilla, no algo que el admin cree o edite.
 *
 * PARA EL PROFE: las proporciones de abajo son una base general para arrancar
 * (el "plato saludable" clásico y variantes). Cambiá los números acá — cada
 * plato tiene que sumar 1 (el test lo controla). El orden importa: la primera
 * porción va arriba del plato y las demás siguen en el sentido del reloj.
 */

export type GrupoPlato = "proteinas" | "carbohidratos" | "verduras";

export const GRUPOS_PLATO: Record<GrupoPlato, { etiqueta: string }> = {
  proteinas: { etiqueta: "Proteínas" },
  carbohidratos: { etiqueta: "Carbohidratos" },
  verduras: { etiqueta: "Verduras y frutas" },
};

export type PorcionPlato = { grupo: GrupoPlato; fraccion: number };

export const PLATOS: Record<string, PorcionPlato[]> = {
  "bajar-de-peso": [
    { grupo: "verduras", fraccion: 1 / 2 },
    { grupo: "proteinas", fraccion: 1 / 4 },
    { grupo: "carbohidratos", fraccion: 1 / 4 },
  ],
  "ganar-masa-muscular": [
    { grupo: "proteinas", fraccion: 1 / 3 },
    { grupo: "carbohidratos", fraccion: 1 / 3 },
    { grupo: "verduras", fraccion: 1 / 3 },
  ],
  mantenimiento: [
    { grupo: "proteinas", fraccion: 1 / 2 },
    { grupo: "verduras", fraccion: 1 / 4 },
    { grupo: "carbohidratos", fraccion: 1 / 4 },
  ],
};

/** null para los objetivos sin plato (Suplementación) o desconocidos. */
export function platoDeObjetivo(slug: string): PorcionPlato[] | null {
  return PLATOS[slug] ?? null;
}

export type PorcionConAngulos = PorcionPlato & {
  /** Grados en el sentido del reloj, 0 = arriba (las 12). */
  desde: number;
  hasta: number;
  medio: number;
};

/**
 * Ángulos de cada porción: la primera queda centrada arriba (como mitad de
 * arriba en el boceto) y las demás siguen en el sentido del reloj hasta
 * cerrar el círculo.
 */
export function porcionesConAngulos(porciones: PorcionPlato[]): PorcionConAngulos[] {
  let actual = porciones.length > 0 ? -(porciones[0].fraccion * 360) / 2 : 0;
  return porciones.map((porcion) => {
    const desde = actual;
    const hasta = actual + porcion.fraccion * 360;
    actual = hasta;
    return { ...porcion, desde, hasta, medio: (desde + hasta) / 2 };
  });
}

const FRACCIONES: [number, string][] = [
  [1 / 2, "½"],
  [1 / 3, "⅓"],
  [2 / 3, "⅔"],
  [1 / 4, "¼"],
  [3 / 4, "¾"],
  [1 / 5, "⅕"],
];

/** "½", "¼", "⅓"… y si no es una fracción común, el porcentaje redondeado. */
export function textoFraccion(fraccion: number): string {
  const comun = FRACCIONES.find(([valor]) => Math.abs(valor - fraccion) < 0.001);
  return comun ? comun[1] : `${Math.round(fraccion * 100)}%`;
}
