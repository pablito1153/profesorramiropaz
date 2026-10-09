import type { Conversacion } from "./conversaciones";
import type { Notificacion } from "./notificaciones";

/**
 * "Sin responder" del profe (filtro de /admin/comentarios), sobre la
 * conversación única del alumno:
 * - `mensaje_alumno`: el último del alumno es posterior al último del profe
 *   (o el profe nunca escribió).
 * - `entrenamiento_completado` con comentario o ficha: no hay ningún mensaje
 *   del profe posterior a la notificación.
 *
 * Que la notificación esté leída NO la saca de "sin responder": "Ya lo vi"
 * limpia la campana, no la deuda con el alumno.
 */
export function esSinResponder(
  notificacion: Notificacion,
  porAlumno: Record<string, Conversacion | undefined>,
): boolean {
  const conversacion = notificacion.alumnoId ? porAlumno[notificacion.alumnoId] : undefined;
  const creada = new Date(notificacion.creadaEn).getTime();
  const delProfe = conversacion?.ultimoDelProfeAt ?? null;

  if (notificacion.tipo === "entrenamiento_completado") {
    const conAlgoQueContestar = Boolean(notificacion.cuerpo) || notificacion.datos.fichas.length > 0;
    if (!conAlgoQueContestar) return false;
    return !delProfe || new Date(delProfe).getTime() <= creada;
  }

  const delAlumno = conversacion?.ultimoDelAlumnoAt ?? null;
  if (!delAlumno) return false;
  return !delProfe || new Date(delAlumno).getTime() > new Date(delProfe).getTime();
}

/**
 * Las conversaciones por alumno. `respondidosAca` son los alumnos a los que el
 * profe contestó en esta pantalla (alumno -> ISO): se refleja como su último
 * mensaje sin esperar a recargar.
 */
export function conversacionesPorAlumno(
  conversaciones: Conversacion[],
  respondidosAca: Record<string, string> = {},
): Record<string, Conversacion | undefined> {
  const porAlumno: Record<string, Conversacion | undefined> = {};
  for (const c of conversaciones) porAlumno[c.alumnoId] = c;
  for (const [alumnoId, cuando] of Object.entries(respondidosAca)) {
    const base = porAlumno[alumnoId];
    porAlumno[alumnoId] = {
      id: base?.id ?? alumnoId,
      alumnoId,
      ultimoMensajeAt: cuando,
      ultimoDelAlumnoAt: base?.ultimoDelAlumnoAt ?? null,
      ultimoDelProfeAt: cuando,
      leidaAlumnoAt: base?.leidaAlumnoAt ?? null,
      leidaProfeAt: base?.leidaProfeAt ?? null,
    };
  }
  return porAlumno;
}
