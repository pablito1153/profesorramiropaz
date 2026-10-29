import "server-only";
import { BUCKET_VIDEOS } from "./comprimir-video";
import { BUCKET_AUDIOS } from "./grabar-audio";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Borra del bucket `conversacion-videos` los archivos que ningún mensaje
 * vigente referencia: videos de conversaciones vencidas (15 días) o borradas,
 * y subidas que el alumno nunca llegó a enviar. La lista la da la función SQL
 * `videos_conversacion_huerfanos` (solo service role); el borrado va por la API
 * de Storage porque `storage.objects` no deja borrar por SQL (y así se libera
 * el archivo físico, no solo la fila). Lo llama el cron diario de Vercel.
 */
export async function limpiarVideosHuerfanos(): Promise<{ borrados: number; error?: string }> {
  return limpiarHuerfanos("videos_conversacion_huerfanos", BUCKET_VIDEOS);
}

/** Lo mismo para los audios: `audios_conversacion_huerfanos` también cuenta como sobrante el audio de más de 15 días. */
export async function limpiarAudiosHuerfanos(): Promise<{ borrados: number; error?: string }> {
  return limpiarHuerfanos("audios_conversacion_huerfanos", BUCKET_AUDIOS);
}

async function limpiarHuerfanos(funcion: string, bucket: string): Promise<{ borrados: number; error?: string }> {
  if (!supabaseAdmin) return { borrados: 0 };
  const { data, error } = await supabaseAdmin.rpc(funcion);
  if (error) return { borrados: 0, error: error.message };
  const nombres = ((data ?? []) as { nombre: string }[]).map((f) => f.nombre);
  let borrados = 0;
  for (let i = 0; i < nombres.length; i += 100) {
    const tanda = nombres.slice(i, i + 100);
    const { data: quitados, error: errorBorrado } = await supabaseAdmin.storage.from(bucket).remove(tanda);
    if (errorBorrado) return { borrados, error: errorBorrado.message };
    borrados += quitados?.length ?? 0;
  }
  return { borrados };
}
