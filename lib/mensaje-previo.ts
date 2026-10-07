/**
 * Mensaje previo del profe para un día ("Antes de empezar"). Lo de acá es puro;
 * la escritura está en `guardarMensajePrevioDia` (lib/rutina-admin.ts).
 */

/** Mismo tope que el CHECK de `entrenamiento_dias.mensaje_previo`. */
export const LARGO_MAXIMO_MENSAJE_PREVIO = 1000;

/**
 * Prepara el texto para guardarlo: recorta los bordes, vacío pasa a null (así
 * borrar el mensaje es dejarlo vacío) y si se pasa del tope devuelve error en
 * vez de cortarlo: el texto es del profe y no se recorta en silencio. El largo
 * se cuenta en caracteres (no en unidades UTF-16), igual que `char_length`.
 */
export function normalizarMensajePrevio(texto: string): { ok: true; valor: string | null } | { ok: false; error: string } {
  const limpio = texto.trim();
  if (limpio.length === 0) return { ok: true, valor: null };
  if (Array.from(limpio).length > LARGO_MAXIMO_MENSAJE_PREVIO) {
    return { ok: false, error: `El mensaje no puede pasar de ${LARGO_MAXIMO_MENSAJE_PREVIO} caracteres.` };
  }
  return { ok: true, valor: limpio };
}

/** Lo que lee la pantalla del alumno: el texto si hay algo que mostrar, null si no (sin tarjeta vacía). */
export function mensajePrevioVisible(mensaje: string | null | undefined, completado: boolean): string | null {
  if (completado || !mensaje) return null;
  return mensaje.trim().length > 0 ? mensaje : null;
}
