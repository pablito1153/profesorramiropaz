import type { GrupoEjemplos } from "./nutrientes";
import type { GrupoPlato } from "./plato-objetivo";

/**
 * Qué alimentos entran en cada porción del plato, según el objetivo y la
 * comida: textos de la nutricionista de la app (documento final,
 * 2026-09-30). Cambian de un objetivo a otro (en Descenso el pan es integral
 * o de salvado; en Masa y Mantenimiento, cualquiera) y entre el desayuno y el
 * almuerzo. Fijos por slug, como el plato (`lib/plato-objetivo.ts`).
 */

type Comida = { desayuno: string[]; almuerzo: string[] };
type EjemplosObjetivo = Partial<Record<GrupoPlato, Comida>>;

const FRUTAS = ["Banana", "Manzana", "Kiwi", "Mandarina", "Naranja", "Frutilla", "Arándanos"];
const VERDURAS_DESAYUNO = ["Tomate", "Rúcula", "Lechuga"];
const VERDURAS_ALMUERZO = ["Tomate", "Rúcula", "Lechuga", "Remolacha", "Pimiento", "Zanahoria", "Cebolla", "Calabaza"];
const PROTEINAS: Comida = {
  desayuno: ["Leche", "Yogur", "Queso", "Ricota", "Huevo"],
  almuerzo: ["Carne (pollo, cerdo, vaca, pescado)", "Huevo", "Queso", "Ricota"],
};
const HIDRATOS_ALMUERZO = ["Papa", "Batata", "Mandioca", "Choclo", "Boniato", "Panes"];
const HIDRATOS_DESAYUNO = ["Galletas o tostadas de arroz", "Granola", "Avena", "Cereales sin azúcar", "Harinas"];
const GRASAS = ["Frutos secos", "Palta", "Semillas", "Aceite"];

/** Verduras y frutas: `desayuno` son las frutas; las verduras van aparte (ver `ejemplosDelPlato`). */
const VERDURAS: Comida = { desayuno: FRUTAS, almuerzo: VERDURAS_ALMUERZO };

export const EJEMPLOS_PLATO: Record<string, EjemplosObjetivo> = {
  "descenso-de-peso": {
    verduras: VERDURAS,
    carbohidratos: {
      desayuno: ["Pan integral o de salvado", ...HIDRATOS_DESAYUNO],
      almuerzo: ["Arroz", "Fideos integrales", "Pastas frescas", ...HIDRATOS_ALMUERZO],
    },
    proteinas: PROTEINAS,
  },
  "ganar-masa-muscular": {
    verduras: VERDURAS,
    carbohidratos: {
      desayuno: ["Pan", ...HIDRATOS_DESAYUNO],
      almuerzo: ["Arroz", "Fideos", "Pastas frescas", ...HIDRATOS_ALMUERZO],
    },
    proteinas: PROTEINAS,
  },
  mantenimiento: {
    verduras: VERDURAS,
    carbohidratos: {
      desayuno: ["Pan", ...HIDRATOS_DESAYUNO],
      almuerzo: ["Arroz", "Fideos", "Pastas frescas", ...HIDRATOS_ALMUERZO],
    },
    proteinas: PROTEINAS,
    grasas: { desayuno: GRASAS, almuerzo: GRASAS },
  },
};

/**
 * Los ejemplos de una porción agrupados por comida, o null si el objetivo no
 * los tiene cargados (se usan los generales de "Conocé los nutrientes").
 */
export function ejemplosDelPlato(objetivo: string, grupo: GrupoPlato): GrupoEjemplos[] | null {
  const comida = EJEMPLOS_PLATO[objetivo]?.[grupo];
  if (!comida) return null;
  if (grupo === "verduras") {
    return [
      { titulo: "Desayuno y merienda · Frutas", items: comida.desayuno },
      { titulo: "Desayuno y merienda · Verduras", items: VERDURAS_DESAYUNO },
      { titulo: "Almuerzo y cena · Verduras", items: comida.almuerzo },
    ];
  }
  return [
    { titulo: "Desayuno y merienda", items: comida.desayuno },
    { titulo: "Almuerzo y cena", items: comida.almuerzo },
  ];
}
