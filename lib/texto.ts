/**
 * Clase de tamaño de fuente para el nombre de un ejercicio: cuanto más
 * largo el texto, más chico, así entra en una sola línea sin achicar los
 * nombres cortos. Es un proxy por longitud de string (no medimos el ancho
 * real del contenedor), pero alcanza para los anchos fijos que maneja esta
 * app (card de alumno, siempre el mismo layout).
 */
export function claseTamanioNombre(nombre: string): string {
  if (nombre.length > 42) return "text-xs";
  if (nombre.length > 28) return "text-sm";
  return "text-base";
}

/** Normaliza para comparar ignorando mayúsculas y acentos (ej: "sentadilla" ~ "Sentadília"). */
export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}
