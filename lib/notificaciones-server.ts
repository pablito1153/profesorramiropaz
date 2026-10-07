import "server-only";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";
import { hayDolor, type FichaDeEjercicio } from "./fichas";
import { consultarConversacionesDeDias } from "./conversaciones-datos";
import type { Conversacion } from "./conversaciones";
import { consultarHistorial, consultarNoLeidas } from "./notificaciones-datos";
import {
  textoEntrenamientoCompletado,
  type DatosPorTipo,
  type EstadoCampana,
  type Notificacion,
  type TipoNotificacion,
} from "./notificaciones";

/**
 * La única puerta para crear notificaciones, de cualquier tipo. Va con la
 * clave de servicio: con su sesión nadie puede insertar en `notificaciones`
 * (así un alumno no puede fabricarlas). Quien la llama decide el destinatario,
 * y tiene que sacarlo de la base, nunca de algo que mandó el cliente.
 */
export async function crearNotificacion<T extends TipoNotificacion>(notificacion: {
  adminId: string;
  alumnoId: string | null;
  tipo: T;
  titulo: string;
  cuerpo: string | null;
  datos: DatosPorTipo[T];
}): Promise<void> {
  if (!supabaseAdmin) throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY.");
  const { error } = await supabaseAdmin.from("notificaciones").insert({
    admin_id: notificacion.adminId,
    alumno_id: notificacion.alumnoId,
    tipo: notificacion.tipo,
    titulo: notificacion.titulo,
    cuerpo: notificacion.cuerpo,
    datos: notificacion.datos,
  });
  if (error) throw new Error(error.message);
}

/**
 * Le avisa al dueño del alumno (`alumnos.owner_admin_id`) que el alumno
 * terminó un entrenamiento. La llama `guardarSesionAction` con `after()`, una
 * vez guardado todo: nunca tira error, porque una falla acá no puede convertir
 * en error un entrenamiento que se guardó bien.
 *
 * Las cuentas `es_prueba` también notifican (así se prueba el flujo). No avisa a nadie si
 * el alumno no tiene dueño. Tampoco si la sesión ya no existe: el profe pudo
 * haber reabierto el día en el medio, y el trigger que limpia las
 * notificaciones de sesiones borradas no habría tenido nada que borrar.
 */
export async function notificarEntrenamientoCompletado(params: {
  alumnoId: string;
  sesionId: string;
  diaId: string;
  duracionSegundos: number | null;
  comentarioGeneral: string | null;
  /** De ejercicios y bloques AMRAP/EMOM, en el orden del plan; solo los que tienen comentario. */
  comentariosEjercicios: { nombre: string; comentario: string }[];
  /** Fichas rápidas de ejercicios y bloques, en el orden del plan. */
  fichas: FichaDeEjercicio[];
}): Promise<void> {
  try {
    if (!supabaseAdmin) return;

    const [respuestaAlumno, respuestaDia, respuestaSesion] = await Promise.all([
      supabaseAdmin.from("alumnos").select("nombre, owner_admin_id").eq("id", params.alumnoId).maybeSingle(),
      supabaseAdmin
        .from("entrenamiento_dias")
        .select("numero_semana, numero_dia, nombre")
        .eq("id", params.diaId)
        .eq("alumno_id", params.alumnoId)
        .maybeSingle(),
      supabaseAdmin.from("sesiones").select("id").eq("id", params.sesionId).maybeSingle(),
    ]);
    const error = respuestaAlumno.error ?? respuestaDia.error ?? respuestaSesion.error;
    if (error) throw new Error(error.message);

    const alumno = respuestaAlumno.data as { nombre: string; owner_admin_id: string | null } | null;
    const dia = respuestaDia.data as { numero_semana: number; numero_dia: number; nombre: string | null } | null;
    if (!alumno || !alumno.owner_admin_id) return;
    if (!dia || !respuestaSesion.data) return;

    const { titulo, cuerpo } = textoEntrenamientoCompletado({
      nombreAlumno: alumno.nombre,
      comentarioGeneral: params.comentarioGeneral,
      comentariosEjercicios: params.comentariosEjercicios,
    });

    await crearNotificacion({
      adminId: alumno.owner_admin_id,
      alumnoId: params.alumnoId,
      tipo: "entrenamiento_completado",
      titulo,
      cuerpo,
      datos: {
        sesionId: params.sesionId,
        diaId: params.diaId,
        numeroSemana: dia.numero_semana,
        numeroDia: dia.numero_dia,
        nombreDia: dia.nombre,
        duracionSegundos: params.duracionSegundos,
        fichas: params.fichas,
        hayDolor: hayDolor(params.fichas),
      },
    });
  } catch (error) {
    console.error("[notificaciones] entrenamiento completado:", error instanceof Error ? error.message : error);
  }
}

/**
 * Las no leídas del admin, para la carga inicial del layout (el botón de
 * notificaciones). Con la sesión del admin (RLS), no con la clave de servicio.
 * Si falla, el botón arranca vacío: no puede tirar abajo el panel entero.
 */
export async function obtenerNotificacionesAdmin(adminId: string): Promise<EstadoCampana> {
  try {
    const supabase = await createClient();
    if (!supabase) return { notificaciones: [], noLeidas: 0 };
    return await consultarNoLeidas(supabase, adminId);
  } catch (error) {
    console.error("[notificaciones] no leídas:", error instanceof Error ? error.message : error);
    return { notificaciones: [], noLeidas: 0 };
  }
}

/** El historial para la página de Comentarios; null si no se pudo cargar. */
export async function obtenerHistorialAdmin(adminId: string): Promise<Notificacion[] | null> {
  try {
    const supabase = await createClient();
    if (!supabase) return [];
    return await consultarHistorial(supabase, adminId);
  } catch (error) {
    console.error("[notificaciones] historial:", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Lo que necesita "Sin responder" de la página de Comentarios: las
 * conversaciones vigentes de los días del historial y los alumnos que ya no
 * son de este admin (cambió el responsable: no puede contestarles, así que sus
 * avisos viejos no cuentan como deuda ni ofrecen "Responder"). null = no se
 * pudo calcular y el filtro se oculta.
 */
export async function obtenerContextoSinResponder(
  adminId: string,
  historial: Notificacion[],
): Promise<{ conversaciones: Conversacion[]; alumnosAjenos: string[] } | null> {
  try {
    const supabase = await createClient();
    if (!supabase || !supabaseAdmin) return null;
    const conversaciones = await consultarConversacionesDeDias(
      supabase,
      historial.map((n) => n.datos.diaId),
    );
    const alumnoIds = [...new Set(historial.map((n) => n.alumnoId).filter((id): id is string => id !== null))];
    const alumnosAjenos: string[] = [];
    for (let i = 0; i < alumnoIds.length; i += 50) {
      const { data, error } = await supabaseAdmin
        .from("alumnos")
        .select("id, owner_admin_id")
        .in("id", alumnoIds.slice(i, i + 50));
      if (error) throw new Error(error.message);
      for (const a of (data ?? []) as { id: string; owner_admin_id: string | null }[]) {
        if (a.owner_admin_id !== adminId) alumnosAjenos.push(a.id);
      }
    }
    return { conversaciones, alumnosAjenos };
  } catch (error) {
    console.error("[notificaciones] sin responder:", error instanceof Error ? error.message : error);
    return null;
  }
}
