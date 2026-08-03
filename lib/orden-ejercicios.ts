/**
 * Orden del catálogo de ejercicios por fecha de alta. La fecha nunca se muestra
 * — sólo ordena — así que vive acá como criterio, no como dato de pantalla.
 *
 * El desempate por nombre no es cosmético: la importación inicial cargó cientos
 * de ejercicios en el mismo instante (973 filas comparten 120 timestamps), y
 * sin un segundo criterio esas filas quedarían en un orden arbitrario que puede
 * cambiar de un render a otro.
 */

export type CriterioOrden = "nuevos" | "viejos" | "nombre-asc" | "nombre-desc";

export const ORDEN_POR_DEFECTO: CriterioOrden = "nuevos";

export type EjercicioOrdenable = { nombre: string; creadoEn: string };

function porNombre(a: EjercicioOrdenable, b: EjercicioOrdenable): number {
  return a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" });
}

/** Devuelve una copia ordenada: no toca la lista original. */
export function ordenarEjercicios<T extends EjercicioOrdenable>(lista: T[], criterio: CriterioOrden): T[] {
  const copia = [...lista];
  switch (criterio) {
    case "nuevos":
      return copia.sort((a, b) => b.creadoEn.localeCompare(a.creadoEn) || porNombre(a, b));
    case "viejos":
      return copia.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn) || porNombre(a, b));
    case "nombre-desc":
      return copia.sort((a, b) => porNombre(b, a));
    case "nombre-asc":
    default:
      return copia.sort(porNombre);
  }
}

/** Los `cantidad` ejercicios dados de alta más recientemente. */
export function ultimosCreados<T extends EjercicioOrdenable>(catalogo: T[], cantidad: number): T[] {
  return ordenarEjercicios(catalogo, "nuevos").slice(0, cantidad);
}
