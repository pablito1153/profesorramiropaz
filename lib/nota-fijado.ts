/**
 * Nota que el profe deja al fijar un alumno ("le falta cargar los días 3 y 4").
 * Lo de acá es puro; la escritura está en lib/alumnos-fijados.ts.
 */

/** Mismo tope que el CHECK de `admin_alumnos_fijados.nota`. */
export const LARGO_MAXIMO_NOTA_FIJADO = 200;

/**
 * Prepara la nota para guardarla: recorta los bordes, vacío pasa a null (borrar
 * la nota es dejarla vacía) y si se pasa del tope devuelve error en vez de
 * cortarla. El largo se cuenta en caracteres, igual que `char_length`.
 */
export function normalizarNotaFijado(texto: string): { ok: true; valor: string | null } | { ok: false; error: string } {
  const limpio = texto.trim();
  if (limpio.length === 0) return { ok: true, valor: null };
  if (Array.from(limpio).length > LARGO_MAXIMO_NOTA_FIJADO) {
    return { ok: false, error: `La nota no puede pasar de ${LARGO_MAXIMO_NOTA_FIJADO} caracteres.` };
  }
  return { ok: true, valor: limpio };
}
