import "server-only";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Crea los mensajes iniciales del hilo del día a partir de los comentarios por
 * ejercicio o bloque de una sesión recién guardada (función SQL
 * `crear_mensajes_de_sesion`; no notifica, ya lo hace "terminó su entrenamiento").
 * Va con la clave de servicio porque la función solo se le concede a ese rol, y
 * el id de la sesión sale de la que el servidor acaba de insertar, nunca del cliente.
 *
 * La llama `guardarSesionAction` dentro de `after()`: nunca tira error. Si falla,
 * el comentario sigue guardado en `sesion_ejercicios.comentario` y solo falta el hilo.
 */
export async function crearMensajesDeSesion(sesionId: string): Promise<void> {
  try {
    if (!supabaseAdmin) return;
    const { error } = await supabaseAdmin.rpc("crear_mensajes_de_sesion", { p_sesion_id: sesionId });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("[conversaciones] mensajes de la sesión:", error instanceof Error ? error.message : error);
  }
}
