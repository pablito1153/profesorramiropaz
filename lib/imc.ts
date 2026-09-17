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
};

// Colores propios de esta barra (no son tokens del tema): la escala
// azul/verde/amarillo/naranja-rojo es un lenguaje visual médico estándar,
// distinto del rol que ya cumplen --color-blue/--color-verde en el resto
// de la app. "saludable" coincide con el verde de Nutrición a propósito.
const CATEGORIAS: DefinicionCategoria[] = [
  { hasta: LIMITE_BAJO_PESO, categoria: "bajo_peso", etiqueta: "Bajo peso", color: "#6fa8dc" },
  { hasta: LIMITE_SALUDABLE, categoria: "saludable", etiqueta: "Rango saludable", color: "#9ddcad" },
  { hasta: LIMITE_SOBREPESO, categoria: "sobrepeso", etiqueta: "Sobrepeso", color: "#e8c468" },
  { hasta: Infinity, categoria: "obesidad", etiqueta: "Obesidad", color: "#e0704a" },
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
    posicionBarra: posicionEnBarra(imc),
  };
}

/** "26,0" / "87,0" — coma decimal, para mostrar IMC y peso/altura. */
export function formatearDecimal(valor: number, decimales = 1): string {
  return valor.toFixed(decimales).replace(".", ",");
}
