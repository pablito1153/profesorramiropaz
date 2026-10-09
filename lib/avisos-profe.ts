import type { MensajeConversacion } from "./conversaciones";

/**
 * Aviso al alumno de que el profe le contestó: la tarjeta del Inicio, el sobre
 * del dock y el puntito por ejercicio. Solo dentro de la app.
 */

/** "Rami te respondió". Sin nombre del responsable, "Tu profe". */
export function textoDelAviso(nombreProfe: string | null): string {
  const quien = nombreProfe?.trim() || "Tu profe";
  return `${quien} te respondió`;
}

/**
 * Los ejercicios y bloques (ids de rutina) con una respuesta del profe que el
 * alumno todavía no vio: mensajes del profe anclados, posteriores a la última
 * vez que leyó la conversación.
 */
export function anclasSinLeer(mensajes: MensajeConversacion[], leidaAlumnoAt: string | null): Set<string> {
  const desde = leidaAlumnoAt ? new Date(leidaAlumnoAt).getTime() : -Infinity;
  const ids = new Set<string>();
  for (const m of mensajes) {
    if (m.autor !== "profe" || new Date(m.creadoEn).getTime() <= desde) continue;
    if (m.rutinaEjercicioId) ids.add(m.rutinaEjercicioId);
    if (m.rutinaBloqueId) ids.add(m.rutinaBloqueId);
  }
  return ids;
}
