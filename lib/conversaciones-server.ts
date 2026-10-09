import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { createClient } from "./supabase/server";
import { consultarConversacion } from "./conversaciones-datos";
import { lineaDeLogSincronizacion, type Conversacion } from "./conversaciones";

/**
 * Pone la conversación de acuerdo con los comentarios de los entrenamientos
 * (función SQL `conversacion_reconciliar_comentarios`, idempotente): crea los
 * renglones que falten y retira los que quedaron sin texto en su fuente.
 * Normalmente no hay nada que hacer: los triggers de las sesiones lo hacen al
 * guardar. Si un trigger falló (el guardado del entrenamiento nunca se frena
 * por eso, y queda un aviso `conversacion_sync_error` en el log de Postgres),
 * esto lo arregla. Va con la clave de servicio porque la función solo se le
 * concede a ese rol. Nunca tira error: devuelve los conteos, o null si falló.
 */
export async function reconciliarComentarios(): Promise<{ creados: number; retirados: number } | null> {
  try {
    if (!supabaseAdmin) return null;
    const { data, error } = await supabaseAdmin.rpc("conversacion_reconciliar_comentarios", { p_importado: false });
    if (error) throw new Error(error.message);
    const r = (data ?? {}) as { creados?: unknown; retirados?: unknown };
    return { creados: Number(r.creados ?? 0), retirados: Number(r.retirados ?? 0) };
  } catch (error) {
    console.error(
      `[conversaciones] ${lineaDeLogSincronizacion("reconciliacion fallida", error instanceof Error ? error.message : String(error))}`,
    );
    return null;
  }
}

/** La cabecera de la conversación del alumno logueado, para el primer render (el puntito del sobre). Si falla, null: el layout no se cae por eso. */
export async function obtenerConversacionDelAlumno(alumnoId: string): Promise<Conversacion | null> {
  try {
    const supabase = await createClient();
    return supabase ? await consultarConversacion(supabase, alumnoId) : null;
  } catch {
    return null;
  }
}
