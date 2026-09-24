/**
 * Cómo se reparte el plato en cada objetivo de Nutrición. Fijo por slug, igual
 * que las fotos de las tarjetas de objetivo: los objetivos son datos de
 * semilla, no algo que el admin cree o edite.
 *
 * PARA EL PROFE: las proporciones de abajo son una base general para arrancar
 * (el "plato saludable" clásico y variantes). Cambiá los porcentajes acá:
 * enteros, y cada plato tiene que sumar 100 (el test lo controla). El orden
 * importa: la primera porción va arriba del plato y las demás siguen en el
 * sentido del reloj.
 */

export type GrupoPlato = "proteinas" | "carbohidratos" | "verduras";

export const GRUPOS_PLATO: Record<GrupoPlato, { etiqueta: string }> = {
  proteinas: { etiqueta: "Proteínas" },
  carbohidratos: { etiqueta: "Hidratos de carbono" },
  verduras: { etiqueta: "Verduras y frutas" },
};

export type PorcionPlato = { grupo: GrupoPlato; porcentaje: number };

export const PLATOS: Record<string, PorcionPlato[]> = {
  "descenso-de-peso": [
    { grupo: "verduras", porcentaje: 50 },
    { grupo: "proteinas", porcentaje: 25 },
    { grupo: "carbohidratos", porcentaje: 25 },
  ],
  "ganar-masa-muscular": [
    // Plato de la nutricionista: medio plato de hidratos para cubrir el superávit.
    { grupo: "carbohidratos", porcentaje: 50 },
    { grupo: "proteinas", porcentaje: 25 },
    { grupo: "verduras", porcentaje: 25 },
  ],
  mantenimiento: [
    { grupo: "proteinas", porcentaje: 50 },
    { grupo: "verduras", porcentaje: 25 },
    { grupo: "carbohidratos", porcentaje: 25 },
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
  let actual = porciones.length > 0 ? -(porciones[0].porcentaje * 3.6) / 2 : 0;
  return porciones.map((porcion) => {
    const desde = actual;
    const hasta = actual + porcion.porcentaje * 3.6;
    actual = hasta;
    return { ...porcion, desde, hasta, medio: (desde + hasta) / 2 };
  });
}
