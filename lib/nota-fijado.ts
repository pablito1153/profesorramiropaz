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

/**
 * Semáforo de urgencia de la nota. Mismos valores que el CHECK de
 * `admin_alumnos_fijados.nota_color`, de lo más urgente a lo resuelto.
 */
export const COLORES_NOTA = ["rojo", "naranja", "amarillo", "verde"] as const;
export type ColorNota = (typeof COLORES_NOTA)[number];

export const INFO_COLOR_NOTA: Record<ColorNota, { label: string; punto: string; texto: string; borde: string }> = {
  rojo: { label: "Hay que arrancar", punto: "bg-danger", texto: "text-danger", borde: "border-l-danger" },
  naranja: { label: "Arrancamos, pero falta", punto: "bg-orange-500", texto: "text-orange-400", borde: "border-l-orange-500" },
  amarillo: { label: "Vamos bien", punto: "bg-amber-400", texto: "text-amber-400", borde: "border-l-amber-400" },
  verde: { label: "Listo", punto: "bg-emerald-500", texto: "text-emerald-500", borde: "border-l-emerald-500" },
};

/** Lo que viene de la base o de un formulario: un color válido, o null. */
export function aColorNota(valor: unknown): ColorNota | null {
  return typeof valor === "string" && (COLORES_NOTA as readonly string[]).includes(valor) ? (valor as ColorNota) : null;
}
