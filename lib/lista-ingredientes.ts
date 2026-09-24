import { normalizarTexto } from "./texto";
import { textoCantidad, type IngredienteReceta, type UnidadIngrediente } from "./ingredientes";

export type RecetaConIngredientes = { id: string; nombre: string; ingredientes: IngredienteReceta[] };

export type ItemListaIngredientes = {
  clave: string;
  nombre: string;
  /** "1,1 kg", "40 g + 1 taza + a gusto"; null si ninguna receta le puso cantidad. */
  cantidad: string | null;
  /** En cuántas comidas planificadas aparece (una receta repetida cuenta cada vez). */
  comidas: number;
  /** Recetas donde aparece, sin repetir, en el orden en que se encontraron. */
  recetas: string[];
};

/** Unidades que se suman sólo entre iguales, en el orden en que se muestran. */
const OTRAS_UNIDADES = ["unidad", "cda", "cdita", "taza", "pizca"] as const satisfies readonly UnidadIngrediente[];

type Acumulado = {
  nombre: string;
  masaG: number;
  volumenMl: number;
  otras: Map<UnidadIngrediente, number>;
  aGusto: boolean;
  sinCantidad: boolean;
  comidas: number;
  recetas: Set<string>;
};

/** "Aceite de oliva" y " aceite de  oliva" son el mismo ingrediente. */
function claveIngrediente(nombre: string): string {
  return normalizarTexto(nombre).trim().replace(/\s+/g, " ");
}

function textoAcumulado(item: Acumulado): string | null {
  const partes: string[] = [];
  if (item.masaG > 0) partes.push(item.masaG >= 1000 ? textoCantidad(item.masaG / 1000, "kg")! : textoCantidad(item.masaG, "g")!);
  if (item.volumenMl > 0) {
    partes.push(item.volumenMl >= 1000 ? textoCantidad(item.volumenMl / 1000, "l")! : textoCantidad(item.volumenMl, "ml")!);
  }
  for (const unidad of OTRAS_UNIDADES) {
    const total = item.otras.get(unidad);
    if (total) partes.push(textoCantidad(total, unidad)!);
  }
  if (item.aGusto) partes.push("a gusto");
  if (partes.length === 0) return null;
  if (item.sinCantidad) partes.push("sin cantidad");
  return partes.join(" + ");
}

/**
 * Lista de compras de un período de Mis comidas: recibe un id de receta por
 * comida planificada (null si la comida quedó sin receta) y suma sus
 * ingredientes, contando cada comida como 1 porción. Masa se suma en gramos y
 * volumen en mililitros; el resto de las unidades, sólo entre iguales.
 */
export function juntarIngredientes(
  recetaIds: (string | null)[],
  recetasPorId: Map<string, RecetaConIngredientes>,
): { items: ItemListaIngredientes[]; comidasSinReceta: number } {
  const porClave = new Map<string, Acumulado>();
  let comidasSinReceta = 0;

  for (const recetaId of recetaIds) {
    const receta = recetaId ? recetasPorId.get(recetaId) : undefined;
    if (!receta) {
      comidasSinReceta += 1;
      continue;
    }

    const vistasEnEstaComida = new Set<string>();
    for (const ingrediente of receta.ingredientes) {
      const clave = claveIngrediente(ingrediente.nombre);
      if (!clave) continue;
      let item = porClave.get(clave);
      if (!item) {
        item = {
          nombre: ingrediente.nombre.trim(),
          masaG: 0,
          volumenMl: 0,
          otras: new Map(),
          aGusto: false,
          sinCantidad: false,
          comidas: 0,
          recetas: new Set(),
        };
        porClave.set(clave, item);
      }
      if (!vistasEnEstaComida.has(clave)) {
        vistasEnEstaComida.add(clave);
        item.comidas += 1;
      }
      item.recetas.add(receta.nombre);

      const { cantidad, unidad } = ingrediente;
      if (unidad === "a_gusto") item.aGusto = true;
      else if (cantidad === null || unidad === null) item.sinCantidad = true;
      else if (unidad === "g") item.masaG += cantidad;
      else if (unidad === "kg") item.masaG += cantidad * 1000;
      else if (unidad === "ml") item.volumenMl += cantidad;
      else if (unidad === "l") item.volumenMl += cantidad * 1000;
      else item.otras.set(unidad, (item.otras.get(unidad) ?? 0) + cantidad);
    }
  }

  const items = [...porClave].map(([clave, item]) => ({
    clave,
    nombre: item.nombre,
    cantidad: textoAcumulado(item),
    comidas: item.comidas,
    recetas: [...item.recetas],
  }));
  items.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return { items, comidasSinReceta };
}
