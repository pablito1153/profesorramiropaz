import { ejemplosDelPlato } from "./ejemplos-plato";
import type { GrupoPlato } from "./plato-objetivo";

/**
 * "Conocé los nutrientes": textos de la nutricionista de la app (2026-09-24),
 * con la ortografía corregida. Fijos en código, como el plato por objetivo:
 * es contenido de referencia, no algo que el admin cargue.
 */

export type IdNutriente = "hidratos" | "proteinas" | "grasas" | "fibra" | "vitaminas";

export type GrupoEjemplos = { titulo: string | null; items: string[] };

export type Nutriente = {
  id: IdNutriente;
  nombre: string;
  descripcion: string;
  ejemplos: GrupoEjemplos[];
};

export const INTRO_NUTRIENTES =
  "Conocer los nutrientes que nuestro cuerpo necesita y qué nos aporta cada alimento nos ayuda a comprender mejor nuestras elecciones alimentarias.";

export const NUTRIENTES: Nutriente[] = [
  {
    id: "hidratos",
    nombre: "Hidratos de carbono",
    descripcion:
      "Son una de las principales fuentes de energía del organismo y tienen un papel especialmente importante durante la actividad física.",
    ejemplos: [
      {
        titulo: null,
        items: [
          "Avena",
          "Pan",
          "Arroz",
          "Fideos",
          "Quinoa",
          "Legumbres (lentejas, garbanzos, porotos, arvejas, soja)",
          "Papa",
          "Batata",
          "Choclo",
          "Mandioca",
          "Galletas o tostadas de arroz",
          "Granola",
        ],
      },
    ],
  },
  {
    id: "proteinas",
    nombre: "Proteínas",
    descripcion:
      "Son necesarias para la formación, el mantenimiento y la reparación de los tejidos, incluida la masa muscular.",
    ejemplos: [
      {
        titulo: null,
        items: ["Huevo", "Leche", "Quesos magros", "Yogur", "Ricota", "Pollo", "Carne vacuna", "Pescado", "Cerdo"],
      },
    ],
  },
  {
    id: "grasas",
    nombre: "Grasas",
    descripcion:
      "Aportan energía sostenida y participan en la producción hormonal, la absorción de vitaminas y el funcionamiento del sistema nervioso.",
    ejemplos: [
      {
        titulo: null,
        items: [
          "Aceite de oliva",
          "Aceite de girasol",
          "Frutos secos (nueces, almendras, castañas, pistachos, maní)",
          "Semillas (chía, lino, sésamo, girasol, zapallo)",
          "Aceitunas",
          "Palta",
          "Pasta de maní",
        ],
      },
    ],
  },
  {
    id: "fibra",
    nombre: "Fibra",
    descripcion: "Contribuye al funcionamiento intestinal y a la saciedad.",
    ejemplos: [
      {
        titulo: "Cereales integrales",
        items: ["Pan y galletas integrales", "Arroz y fideos integrales", "Avena"],
      },
      { titulo: "Otros", items: ["Frutas y verduras con cáscara", "Frutos secos"] },
    ],
  },
  {
    id: "vitaminas",
    nombre: "Vitaminas y minerales",
    descripcion: "Son esenciales para las funciones vitales de nuestro cuerpo.",
    ejemplos: [
      {
        titulo: "Frutas",
        items: ["Manzana", "Banana", "Pera", "Frutillas", "Kiwi", "Durazno", "Ciruelas", "Uva", "Naranja", "Mandarina"],
      },
      {
        titulo: "Verduras",
        items: ["Lechuga", "Rúcula", "Tomate", "Cebolla", "Pimientos", "Zanahoria", "Zapallito"],
      },
    ],
  },
];

/** Qué nutriente explica cada porción del plato por objetivo (para mostrar sus ejemplos al tocarla). */
export const NUTRIENTE_DE_GRUPO: Record<GrupoPlato, IdNutriente> = {
  carbohidratos: "hidratos",
  proteinas: "proteinas",
  verduras: "vitaminas",
  grasas: "grasas",
};

export function nutriente(id: IdNutriente): Nutriente {
  const encontrado = NUTRIENTES.find((n) => n.id === id);
  if (!encontrado) throw new Error(`Nutriente desconocido: ${id}`);
  return encontrado;
}

/**
 * Ejemplos que en el plato van sin el detalle entre paréntesis: ahí se leen
 * de un vistazo y "Legumbres" alcanza. En "Conocé los nutrientes" se muestran
 * completos. Se compara por el nombre antes del paréntesis.
 */
const SIN_DETALLE_EN_PLATO = ["Legumbres"];

/**
 * El nutriente de una porción del plato. Si el objetivo tiene ejemplos propios
 * por comida (`lib/ejemplos-plato.ts`), van esos; si no, los generales
 * acortados según `SIN_DETALLE_EN_PLATO`.
 */
export function nutrienteDelPlato(grupo: GrupoPlato, objetivo?: string): Nutriente {
  const completo = nutriente(NUTRIENTE_DE_GRUPO[grupo]);
  const porComida = objetivo ? ejemplosDelPlato(objetivo, grupo) : null;
  if (porComida) return { ...completo, ejemplos: porComida };
  return {
    ...completo,
    ejemplos: completo.ejemplos.map((grupoEjemplos) => ({
      ...grupoEjemplos,
      items: grupoEjemplos.items.map((item) => {
        const nombre = item.split(" (")[0];
        return SIN_DETALLE_EN_PLATO.includes(nombre) ? nombre : item;
      }),
    })),
  };
}
