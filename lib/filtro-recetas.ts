import { normalizarTexto } from "./texto";

/**
 * Filtros del selector de recetas de "Mis comidas": primero el objetivo,
 * después una etiqueta (alta proteína, bajas calorías...), más la búsqueda
 * por nombre. Todo del lado del cliente sobre el catálogo ya traído.
 */

/** Valor de "sin filtro" para el objetivo y la etiqueta. */
export const TODOS = "todos";

type Opcion = { id: string; nombre: string; orden: number };
type RecetaFiltrable = { nombre: string; objetivos: Opcion[]; etiquetas: Opcion[] };

export type FiltrosReceta = { objetivo: string; etiqueta: string; busqueda: string };

/** Sin repetir, en el orden que definió la nutricionista. */
function unicasOrdenadas(listas: Opcion[][]): Opcion[] {
  const vistas = new Map<string, Opcion>();
  for (const lista of listas) for (const item of lista) vistas.set(item.id, item);
  return [...vistas.values()].sort((a, b) => a.orden - b.orden);
}

function delObjetivo<R extends RecetaFiltrable>(recetas: R[], objetivo: string): R[] {
  return objetivo === TODOS ? recetas : recetas.filter((r) => r.objetivos.some((o) => o.id === objetivo));
}

/**
 * Los chips que tiene sentido mostrar: los objetivos que aparecen entre las
 * recetas y, del objetivo elegido, sólo las etiquetas que todavía tienen
 * alguna receta (así ningún chip lleva a una lista vacía).
 */
export function opcionesDeFiltro(recetas: RecetaFiltrable[], objetivo: string): { objetivos: Opcion[]; etiquetas: Opcion[] } {
  return {
    objetivos: unicasOrdenadas(recetas.map((r) => r.objetivos)),
    etiquetas: unicasOrdenadas(delObjetivo(recetas, objetivo).map((r) => r.etiquetas)),
  };
}

/**
 * Las recetas que pasan los tres filtros. Una etiqueta que ya no existe para
 * el objetivo elegido (el alumno cambió de objetivo con una etiqueta marcada)
 * cuenta como "todas", en vez de dejar la lista vacía sin explicación.
 */
export function filtrarRecetas<R extends RecetaFiltrable>(recetas: R[], { objetivo, etiqueta, busqueda }: FiltrosReceta): R[] {
  const porObjetivo = delObjetivo(recetas, objetivo);
  const etiquetaVigente =
    etiqueta !== TODOS && porObjetivo.some((r) => r.etiquetas.some((e) => e.id === etiqueta)) ? etiqueta : TODOS;
  const termino = normalizarTexto(busqueda.trim());

  return porObjetivo.filter((receta) => {
    if (etiquetaVigente !== TODOS && !receta.etiquetas.some((e) => e.id === etiquetaVigente)) return false;
    if (!termino) return true;
    return normalizarTexto(`${receta.nombre} ${receta.etiquetas.map((e) => e.nombre).join(" ")}`).includes(termino);
  });
}

/** La etiqueta que queda marcada: si ya no está entre las disponibles, vuelve a "todas". */
export function etiquetaVigente(etiqueta: string, disponibles: Opcion[]): string {
  return etiqueta !== TODOS && disponibles.some((e) => e.id === etiqueta) ? etiqueta : TODOS;
}
