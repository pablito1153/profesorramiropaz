import { tieneSinLeer, type Conversacion, type MensajeConversacion } from "./conversaciones";

/**
 * Aviso al alumno de que el profe le contestó (parte D del spec de
 * comunicación profe-alumno). Solo dentro de la app: la tarjeta del Inicio y
 * el puntito por ejercicio. Acá vive lo puro; la lectura está en
 * `conversaciones-datos.ts`.
 */

export type DiaParaAviso = { id: string; numeroSemana: number; numeroDia: number };

export type AvisoProfe = {
  diaId: string;
  /** "Semana 2 · Día 1", o una frase genérica si el día ya no existe. */
  etiqueta: string;
  /** Cuándo escribió el profe por última vez (ISO): ordena de más reciente a más vieja. */
  ultimoAt: string;
};

export function etiquetaDelDia(dia: DiaParaAviso | undefined): string {
  return dia ? `Semana ${dia.numeroSemana} · Día ${dia.numeroDia}` : "un día de tu rutina";
}

/** "Rami te respondió sobre Semana 2 · Día 1". Sin nombre del responsable, "Tu profe". */
export function textoDelAviso(nombreProfe: string | null, etiqueta: string): string {
  const quien = nombreProfe?.trim() || "Tu profe";
  return `${quien} te respondió sobre ${etiqueta}`;
}

/**
 * Una entrada por conversación con algo del profe sin leer, la más reciente
 * primero. Un día que ya no está (período archivado o borrado) no rompe: queda
 * con la etiqueta genérica.
 */
export function armarAvisosDelProfe(conversaciones: Conversacion[], dias: DiaParaAviso[]): AvisoProfe[] {
  const porId = new Map(dias.map((d) => [d.id, d]));
  return conversaciones
    .filter((c) => tieneSinLeer(c, "alumno"))
    .map((c) => ({
      diaId: c.diaId,
      etiqueta: etiquetaDelDia(porId.get(c.diaId)),
      ultimoAt: c.ultimoDelProfeAt ?? c.ultimoMensajeAt,
    }))
    .sort((a, b) => b.ultimoAt.localeCompare(a.ultimoAt));
}

/**
 * Los ejercicios y bloques (ids de rutina) con una respuesta del profe que el
 * alumno todavía no vio: mensajes del profe anclados, posteriores a la última
 * vez que leyó el día. No hay lectura por ejercicio: se lee todo el día junto.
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
