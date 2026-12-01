/**
 * Categorías de gasto. Módulo puro (sin `server-only`): lo usan el servidor
 * (validación y cuentas en lib/finanzas.ts) y los formularios del navegador.
 *
 * Sumar una categoría es agregar una línea acá y en el CHECK de
 * `finanzas_gastos.categoria` (migración `20261001150100_crear_finanzas_gastos.sql`).
 */
export const CATEGORIAS_GASTO = [
  { codigo: "alquiler", etiqueta: "Alquiler" },
  { codigo: "equipamiento", etiqueta: "Equipamiento" },
  { codigo: "publicidad", etiqueta: "Publicidad" },
  { codigo: "colaboradores", etiqueta: "Colaboradores" },
  { codigo: "software", etiqueta: "Apps y software" },
  { codigo: "impuestos", etiqueta: "Impuestos" },
  { codigo: "auto", etiqueta: "Auto y seguro" },
  { codigo: "muebles", etiqueta: "Muebles y escritorio" },
  { codigo: "otros", etiqueta: "Otros" },
] as const;

export type CategoriaGasto = (typeof CATEGORIAS_GASTO)[number]["codigo"];

/** Largo máximo de la nota de un gasto (el CHECK de la base dice lo mismo). */
export const NOTA_GASTO_MAX = 120;

export function esCategoriaGasto(valor: string): valor is CategoriaGasto {
  return CATEGORIAS_GASTO.some((c) => c.codigo === valor);
}

export function etiquetaCategoriaGasto(codigo: CategoriaGasto): string {
  return CATEGORIAS_GASTO.find((c) => c.codigo === codigo)?.etiqueta ?? codigo;
}
