/**
 * Clase de tamaño de fuente para el nombre de un ejercicio: cuanto más
 * largo el texto, más chico, así entra en una sola línea sin achicar los
 * nombres cortos. Es un proxy por longitud de string (no medimos el ancho
 * real del contenedor), pero alcanza para los anchos fijos que maneja esta
 * app (card de alumno, siempre el mismo layout).
 *
 * El `leading-6` va en los tres escalones a propósito. Cada `text-*` de
 * Tailwind trae su propio interlineado (24px, 20px, 16px), así que sin
 * fijarlo el renglón del nombre —y con él la tarjeta entera— medía distinto
 * según el largo del ejercicio: dos tarjetas seguidas quedaban desalineadas
 * por un dato del contenido. Se elige 24px, el de `text-base`, porque es el
 * alto que ya tenían los nombres cortos: los largos suben a esa altura en vez
 * de que los cortos bajen.
 */
export function claseTamanioNombre(nombre: string): string {
  if (nombre.length > 42) return "text-xs leading-6";
  if (nombre.length > 28) return "text-sm leading-6";
  return "text-base leading-6";
}

/** Normaliza para comparar ignorando mayúsculas y acentos (ej: "sentadilla" ~ "Sentadília"). */
export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}
