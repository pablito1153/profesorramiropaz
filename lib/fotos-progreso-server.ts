import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { esPose, type FotoProgreso } from "./fotos-progreso";

export const BUCKET_PROGRESO = "progreso-fotos";

/** Las URLs firmadas duran lo mismo que las de antropometría. */
const DURACION_URL_SEGUNDOS = 60 * 60;

/**
 * Todas las fotos de progreso de un alumno, con URL firmada. Quien llama
 * tiene que haber verificado antes que puede verlas (el propio alumno
 * logueado, o un admin): acá se usa la service role porque el bucket no
 * tiene policies y es la única forma de firmar.
 */
export async function listarFotosProgreso(alumnoId: string): Promise<FotoProgreso[]> {
  if (!supabaseAdmin) return [];

  const { data, error } = await supabaseAdmin
    .from("progreso_fotos")
    .select("id, fecha, pose, storage_path")
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: false });
  if (error) {
    console.error("[progreso] listar fotos:", error.message);
    return [];
  }

  const filas = (data ?? []).filter((fila) => esPose(fila.pose));
  if (filas.length === 0) return [];

  const { data: firmadas } = await supabaseAdmin.storage
    .from(BUCKET_PROGRESO)
    .createSignedUrls(
      filas.map((fila) => fila.storage_path),
      DURACION_URL_SEGUNDOS,
    );
  const urlPorPath = new Map((firmadas ?? []).map((item) => [item.path, item.signedUrl]));

  return filas.map((fila) => ({
    id: fila.id,
    fecha: fila.fecha,
    pose: fila.pose,
    url: urlPorPath.get(fila.storage_path) ?? null,
  }));
}
