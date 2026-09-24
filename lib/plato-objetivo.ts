/**
 * Cómo se reparte el plato en cada objetivo de Nutrición. Fijo por slug, igual
 * que las fotos de las tarjetas de objetivo: los objetivos son datos de
 * semilla, no algo que el admin cree o edite.
 *
 * Proporciones de los platos de la nutricionista de la app (2026-09-24). Un
 * objetivo puede tener más de una opción de plato (Descenso de peso tiene
 * dos, indistintas). Los porcentajes son enteros y cada plato tiene que sumar
 * 100 (el test lo controla). El orden importa: la primera porción va arriba
 * del plato y las demás siguen en el sentido del reloj.
 */

export type GrupoPlato = "proteinas" | "carbohidratos" | "verduras" | "grasas";

export const GRUPOS_PLATO: Record<GrupoPlato, { etiqueta: string }> = {
  proteinas: { etiqueta: "Proteínas" },
  carbohidratos: { etiqueta: "Hidratos de carbono" },
  verduras: { etiqueta: "Verduras y frutas" },
  grasas: { etiqueta: "Grasas" },
};

export type PorcionPlato = { grupo: GrupoPlato; porcentaje: number };

/** Una forma de armar el plato; `nombre` sólo hace falta si el objetivo tiene más de una. */
export type OpcionPlato = { nombre: string; porciones: PorcionPlato[] };

export const PLATOS: Record<string, OpcionPlato[]> = {
  "descenso-de-peso": [
    {
      nombre: "Opción 1",
      porciones: [
        { grupo: "verduras", porcentaje: 50 },
        { grupo: "proteinas", porcentaje: 25 },
        { grupo: "carbohidratos", porcentaje: 25 },
      ],
    },
    {
      nombre: "Opción 2",
      porciones: [
        { grupo: "verduras", porcentaje: 50 },
        { grupo: "proteinas", porcentaje: 50 },
      ],
    },
  ],
  "ganar-masa-muscular": [
    {
      nombre: "Plato",
      // Medio plato de hidratos para cubrir el superávit.
      porciones: [
        { grupo: "carbohidratos", porcentaje: 50 },
        { grupo: "proteinas", porcentaje: 25 },
        { grupo: "verduras", porcentaje: 25 },
      ],
    },
  ],
  mantenimiento: [
    {
      nombre: "Plato",
      // Casi tercios más una porción chica de grasas. La nutricionista pasó el
      // dibujo sin números: estos salen de medir sus porciones a ojo.
      porciones: [
        { grupo: "carbohidratos", porcentaje: 28 },
        { grupo: "grasas", porcentaje: 8 },
        { grupo: "proteinas", porcentaje: 31 },
        { grupo: "verduras", porcentaje: 33 },
      ],
    },
  ],
};

/** null para los objetivos sin plato (Suplementación) o desconocidos. */
export function platoDeObjetivo(slug: string): OpcionPlato[] | null {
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
