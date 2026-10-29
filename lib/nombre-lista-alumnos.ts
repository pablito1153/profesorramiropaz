/**
 * Nombre de una lista propia de alumnos ("Por terminar"). Lo de acá es puro;
 * la escritura está en lib/listas-alumnos.ts.
 */

/** Mismo tope que el CHECK de `admin_listas_alumnos.nombre`. */
export const LARGO_MAXIMO_NOMBRE_LISTA = 40;

/**
 * Recorta los bordes y junta espacios repetidos. Vacío o pasado del tope
 * devuelve error en vez de inventar o cortar el nombre.
 */
export function normalizarNombreLista(texto: string): { ok: true; valor: string } | { ok: false; error: string } {
  const limpio = texto.trim().replace(/\s+/g, " ");
  if (limpio.length === 0) return { ok: false, error: "Ponele un nombre a la lista." };
  if (Array.from(limpio).length > LARGO_MAXIMO_NOMBRE_LISTA) {
    return { ok: false, error: `El nombre no puede pasar de ${LARGO_MAXIMO_NOMBRE_LISTA} caracteres.` };
  }
  return { ok: true, valor: limpio };
}

/** Si ya hay otra lista con ese nombre, sin mirar mayúsculas (igual que el índice único de la base). */
export function nombreRepetido(nombre: string, existentes: { id: string; nombre: string }[], salvoId?: string): boolean {
  const clave = nombre.trim().toLocaleLowerCase("es");
  return existentes.some((l) => l.id !== salvoId && l.nombre.trim().toLocaleLowerCase("es") === clave);
}
