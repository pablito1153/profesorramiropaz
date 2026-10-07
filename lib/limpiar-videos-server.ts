import "server-only";
import { BUCKET_VIDEOS } from "./comprimir-video";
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
  if (!supabaseAdmin) return { borrados: 0 };
  const { data, error } = await supabaseAdmin.rpc("videos_conversacion_huerfanos");
  if (error) return { borrados: 0, error: error.message };
  const nombres = ((data ?? []) as { nombre: string }[]).map((f) => f.nombre);
  let borrados = 0;
  for (let i = 0; i < nombres.length; i += 100) {
    const tanda = nombres.slice(i, i + 100);
    const { data: quitados, error: errorBorrado } = await supabaseAdmin.storage.from(BUCKET_VIDEOS).remove(tanda);
    if (errorBorrado) return { borrados, error: errorBorrado.message };
    borrados += quitados?.length ?? 0;
  }
  return { borrados };
}
