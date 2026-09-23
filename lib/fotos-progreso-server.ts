import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import { esPose, type FotoProgreso } from "./fotos-progreso";

export const BUCKET_PROGRESO = "progreso-fotos";

/** Las URLs firmadas duran lo mismo que las de antropometría. */
const DURACION_URL_SEGUNDOS = 60 * 60;

/**
 * Todas las fotos de progreso de un alumno, con URL firmada. Es para el
 * PROPIO alumno logueado: el panel del profe usa `listarFotosProgresoParaProfe`,
 * que respeta si el alumno las comparte. Acá se usa la service role porque el
 * bucket no tiene policies y es la única forma de firmar.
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

/**
 * Si el alumno comparte sus fotos de progreso con su profe. Ante cualquier
 * error se asume que NO (falla cerrado): es preferible que el profe no vea
 * algo a mostrar fotos que el alumno quiso privadas.
 */
export async function fotosProgresoCompartidas(alumnoId: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { data, error } = await supabaseAdmin
    .from("alumnos")
    .select("fotos_progreso_compartidas")
    .eq("id", alumnoId)
    .maybeSingle();
  if (error) {
    console.error("[progreso] leer privacidad:", error.message);
    return false;
  }
  return data?.fotos_progreso_compartidas === true;
}

/**
 * Las fotos que ve el PROFE en la ficha del alumno. Si el alumno no las
 * comparte no se consultan ni se firman URLs: no salen del servidor.
 */
export async function listarFotosProgresoParaProfe(
  alumnoId: string,
): Promise<{ compartidas: boolean; fotos: FotoProgreso[] }> {
  const compartidas = await fotosProgresoCompartidas(alumnoId);
  if (!compartidas) return { compartidas: false, fotos: [] };
  return { compartidas: true, fotos: await listarFotosProgreso(alumnoId) };
}
