/**
 * Cálculo y clasificación de IMC. Único lugar del código con los números de
 * los rangos (18.5/25/30) y con el dominio visual de la barra — evitar que
 * se repitan sueltos por los componentes.
 *
 * La fórmula y las categorías son las estándar para adultos (solo peso y
 * altura). A propósito no usan edad ni sexo: no aplican una clasificación
 * pediátrica, que necesitaría tablas propias por edad y sexo.
 */

export const LIMITE_BAJO_PESO = 18.5;
export const LIMITE_SALUDABLE = 25;
export const LIMITE_SOBREPESO = 30;

/** Límites que se marcan como referencia debajo de la barra visual. */
export const LIMITES_IMC = [LIMITE_BAJO_PESO, LIMITE_SALUDABLE, LIMITE_SOBREPESO] as const;

export type CategoriaImc = "bajo_peso" | "saludable" | "sobrepeso" | "obesidad";

type DefinicionCategoria = {
  hasta: number;
  categoria: CategoriaImc;
  etiqueta: string;
  color: string;
  /**
   * Qué significa este resultado en particular — se muestra debajo del badge,
   * en `ResultadoImc`. Textos de la nutricionista de la app (2026-09-24).
   */
  explicacion: string;
};

// Colores propios de esta barra (no son tokens del tema): la escala
// azul/verde/amarillo/naranja-rojo es un lenguaje visual médico estándar,
// distinto del rol que ya cumplen --color-blue/--color-verde en el resto
// de la app. "saludable" coincide con el verde de Nutrición a propósito. Más
// saturados que un pastel clásico a propósito: en la tarjeta oscura una
// paleta muy lavada quedaba apagada.
// El "sobrepeso" (#f5b942) además está copiado como `--color-ambar-light` en
// app/globals.css, que lo usa de acento en el CTA "Podés explorar" de la card
// de IMC. Si cambia acá, cambiarlo allá.
const CATEGORIAS: DefinicionCategoria[] = [
  {
    hasta: LIMITE_BAJO_PESO,
    categoria: "bajo_peso",
    etiqueta: "Bajo peso",
    color: "#4a90d9",
    explicacion: "Indica un peso inferior al esperado en relación con la altura.",
  },
  {
    hasta: LIMITE_SALUDABLE,
    categoria: "saludable",
    etiqueta: "Rango normal",
    color: "#4ad980",
    explicacion:
      "Indica una relación entre peso y altura dentro del rango considerado normal para la población adulta.",
  },
  {
    hasta: LIMITE_SOBREPESO,
    categoria: "sobrepeso",
    etiqueta: "Sobrepeso",
    color: "#f5b942",
    explicacion:
      "Indica un peso superior al rango considerado normal en relación con la altura y puede asociarse con un mayor riesgo para la salud.",
  },
  {
    hasta: Infinity,
    categoria: "obesidad",
    etiqueta: "Obesidad",
    color: "#e8492a",
    explicacion:
      "Indica un peso elevado en relación con la talla y se asocia con un mayor riesgo de desarrollar diferentes problemas de salud.",
  },
];

/** Dominio visual de la barra: IMC fuera de este rango se clampea, así un valor extremo no rompe el layout. */
export const DOMINIO_BARRA = { min: 15, max: 40 } as const;

/** Los 4 tramos de color de la barra, con su ancho en % ya recortado al dominio visual. */
export const SEGMENTOS_BARRA_IMC = CATEGORIAS.map((cat, indice) => {
  const desde = indice === 0 ? DOMINIO_BARRA.min : CATEGORIAS[indice - 1].hasta;
  const hasta = Math.min(cat.hasta, DOMINIO_BARRA.max);
  return {
    categoria: cat.categoria,
    etiqueta: cat.etiqueta,
    color: cat.color,
    anchoPorcentaje: ((hasta - desde) / (DOMINIO_BARRA.max - DOMINIO_BARRA.min)) * 100,
  };
});

/** Posición (0-100) de un valor de IMC dentro del dominio visual de la barra, clampeada en los extremos. */
export function posicionEnBarra(imc: number): number {
  const clampeado = Math.min(Math.max(imc, DOMINIO_BARRA.min), DOMINIO_BARRA.max);
  return ((clampeado - DOMINIO_BARRA.min) / (DOMINIO_BARRA.max - DOMINIO_BARRA.min)) * 100;
}

// Rangos humanos razonables para una medición: bastante amplios para no
// rechazar un caso real, pero suficientes para descartar tipeos (ej. "0",
// "-70", "7000", o la altura en metros: "1.75").
export const PESO_MIN = 20;
export const PESO_MAX = 400;
export const ALTURA_MIN = 90;
export const ALTURA_MAX = 250;

/** ¿Peso y altura están dentro de los rangos de arriba? */
export function medicionEnRango(pesoKg: number, alturaCm: number): boolean {
  return (
    Number.isFinite(pesoKg) &&
    Number.isFinite(alturaCm) &&
    pesoKg >= PESO_MIN &&
    pesoKg <= PESO_MAX &&
    alturaCm >= ALTURA_MIN &&
    alturaCm <= ALTURA_MAX
  );
}

/** IMC = peso (kg) / altura (m)². */
export function calcularImc(pesoKg: number, alturaCm: number): number {
  const alturaM = alturaCm / 100;
  return pesoKg / (alturaM * alturaM);
}

export type ClasificacionImc = {
  imc: number;
  categoria: CategoriaImc;
  etiqueta: string;
  color: string;
  explicacion: string;
  posicionBarra: number;
};

/** Clasifica un IMC ya calculado según los rangos estándar para adultos. */
export function clasificarImc(imc: number): ClasificacionImc {
  const nivel = CATEGORIAS.find((cat) => imc < cat.hasta) ?? CATEGORIAS[CATEGORIAS.length - 1];
  return {
    imc,
    categoria: nivel.categoria,
    etiqueta: nivel.etiqueta,
    color: nivel.color,
    explicacion: nivel.explicacion,
    posicionBarra: posicionEnBarra(imc),
  };
}

/**
 * Qué objetivo de Nutrición conviene mirar según el resultado del IMC. Son
 * slugs, no ids: los 4 objetivos son datos de semilla fijos (ver
 * `BibliotecaNutricion`), no algo que el admin pueda renombrar o borrar.
 */
export const OBJETIVO_SUGERIDO_POR_CATEGORIA: Record<CategoriaImc, string> = {
  bajo_peso: "ganar-masa-muscular",
  saludable: "mantenimiento",
  sobrepeso: "descenso-de-peso",
  obesidad: "descenso-de-peso",
};

/** "26,0" / "87,0" — coma decimal, para mostrar IMC y peso/altura. */
export function formatearDecimal(valor: number, decimales = 1): string {
  return valor.toFixed(decimales).replace(".", ",");
}

/** Agua diaria recomendada (ml): 35 ml por kg de peso corporal, fórmula de la nutricionista. Orientativa. */
export function mlAguaRecomendados(pesoKg: number): number {
  return pesoKg * 35;
}
