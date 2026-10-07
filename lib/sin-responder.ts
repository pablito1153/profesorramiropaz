import { DIAS_DE_VIGENCIA, type Conversacion } from "./conversaciones";
import type { Notificacion } from "./notificaciones";

/**
 * "Sin responder" del profe (filtro de /admin/comentarios):
 * - `mensaje_alumno`: la conversación del día tiene un mensaje del alumno
 *   posterior al último del profe (o el profe nunca escribió).
 * - `entrenamiento_completado` con comentario o ficha: el día no tiene ningún
 *   mensaje del profe posterior a la notificación.
 *
 * Si no hay conversación a la vista (nunca existió o venció: la RLS no deja
 * ver las de más de 15 días), no hay ningún mensaje del profe; pero una
 * notificación de más de 15 días ya no se puede contestar en ese hilo, así que
 * esa no cuenta (si no, quedaría para siempre en la lista).
 *
 * Que la notificación esté leída NO la saca de "sin responder": "Ya lo vi"
 * limpia la campana, no la deuda con el alumno.
 */
export function esSinResponder(
  notificacion: Notificacion,
  conversaciones: Record<string, Conversacion | undefined>,
  ahora: number = Date.now(),
): boolean {
  const conversacion = conversaciones[notificacion.datos.diaId];
  const creada = new Date(notificacion.creadaEn).getTime();

  if (notificacion.tipo === "entrenamiento_completado") {
    const conAlgoQueContestar = Boolean(notificacion.cuerpo) || notificacion.datos.fichas.length > 0;
    if (!conAlgoQueContestar) return false;
    if (!conversacion) return !vencida(creada, ahora);
    const delProfe = conversacion.ultimoDelProfeAt;
    return !delProfe || new Date(delProfe).getTime() <= creada;
  }

  if (!conversacion) return !vencida(creada, ahora);
  const delAlumno = conversacion.ultimoDelAlumnoAt;
  if (!delAlumno) return false;
  const delProfe = conversacion.ultimoDelProfeAt;
  return !delProfe || new Date(delAlumno).getTime() > new Date(delProfe).getTime();
}

function vencida(creada: number, ahora: number): boolean {
  return ahora - creada > DIAS_DE_VIGENCIA * 24 * 60 * 60 * 1000;
}
