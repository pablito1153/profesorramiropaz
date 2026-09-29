"use server";

import { revalidatePath } from "next/cache";
import { getAlumnoActual } from "@/lib/alumnos";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { esPose, formatoFoto, validarFechaToma, type FotoProgreso } from "@/lib/fotos-progreso";
import { BUCKET_PROGRESO } from "@/lib/fotos-progreso-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Igual que el `file_size_limit` del bucket. */
const MAX_BYTES = 2 * 1024 * 1024;

export type ResultadoSubida = { ok: true; foto: FotoProgreso } | { ok: false; error: string };

/**
 * Sólo un alumno activo con fila en `alumnos` (un admin logueado no cuenta:
 * `getAlumnoActual` le inventa un alumno a cualquier usuario sin fila).
 */
async function alumnoHabilitado(): Promise<string | null> {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo || !supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("alumnos").select("id, activo").eq("id", alumno.id).maybeSingle();
  return data?.activo ? data.id : null;
}

/**
 * Sube (o reemplaza) la foto de una pose en una fecha. El navegador ya la
 * comprimió a WebP; acá se vuelve a validar todo porque la acción se puede
 * llamar a mano. Si la pose ya tenía foto ese día, la fila se actualiza y el
 * archivo viejo se borra; si la fila falla, se borra el archivo recién subido
 * para no dejar huérfanos en el bucket.
 */
export async function subirFotoProgresoAction(formData: FormData): Promise<ResultadoSubida> {
  const alumnoId = await alumnoHabilitado();
  if (!alumnoId || !supabaseAdmin) return { ok: false, error: "Tu cuenta no puede subir fotos en este momento." };

  const pose = String(formData.get("pose") ?? "");
  const fecha = String(formData.get("fecha") ?? "");
  const archivo = formData.get("imagen");

  if (!esPose(pose)) return { ok: false, error: "La pose no es válida." };
  const errorFecha = validarFechaToma(fecha, fechaISO(hoyArgentina()));
  if (errorFecha) return { ok: false, error: errorFecha };
  if (!(archivo instanceof Blob) || archivo.size === 0) return { ok: false, error: "Elegí una foto." };
  if (archivo.size > MAX_BYTES) return { ok: false, error: "La foto es demasiado pesada. Probá con otra." };
  // El navegador manda WebP, o JPEG si no puede codificar WebP (Safari en iPhone).
  const formato = formatoFoto(new Uint8Array(await archivo.slice(0, 12).arrayBuffer()));
  if (!formato) return { ok: false, error: "No pudimos leer esa imagen. Probá con otra." };

  const { data: anterior } = await supabaseAdmin
    .from("progreso_fotos")
    .select("storage_path")
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha)
    .eq("pose", pose)
    .maybeSingle();

  const path = `${alumnoId}/${fecha}-${pose}-${crypto.randomUUID()}.${formato === "jpeg" ? "jpg" : "webp"}`;
  const { error: errorSubida } = await supabaseAdmin.storage
    .from(BUCKET_PROGRESO)
    .upload(path, archivo, { contentType: `image/${formato}`, upsert: false });
  if (errorSubida) {
    console.error("[progreso] subir foto:", errorSubida.message);
    return { ok: false, error: "No se pudo subir la foto. Probá de nuevo." };
  }

  const { data: fila, error: errorFila } = await supabaseAdmin
    .from("progreso_fotos")
    .upsert({ alumno_id: alumnoId, fecha, pose, storage_path: path }, { onConflict: "alumno_id,fecha,pose" })
    .select("id")
    .single();
  if (errorFila || !fila) {
    await supabaseAdmin.storage.from(BUCKET_PROGRESO).remove([path]);
    console.error("[progreso] guardar fila:", errorFila?.message);
    return { ok: false, error: "No se pudo guardar la foto. Probá de nuevo." };
  }

  if (anterior?.storage_path && anterior.storage_path !== path) {
    await supabaseAdmin.storage.from(BUCKET_PROGRESO).remove([anterior.storage_path]);
  }

  const { data: firmada } = await supabaseAdmin.storage.from(BUCKET_PROGRESO).createSignedUrl(path, 60 * 60);
  revalidatePath("/entrenamientos/historial");
  return { ok: true, foto: { id: fila.id, fecha, pose, url: firmada?.signedUrl ?? null } };
}

/** Borra una foto propia: la fila y el archivo. */
export async function eliminarFotoProgresoAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const alumnoId = await alumnoHabilitado();
  if (!alumnoId || !supabaseAdmin) return { ok: false, error: "Tu cuenta no puede borrar fotos en este momento." };

  const { data: fila } = await supabaseAdmin
    .from("progreso_fotos")
    .delete()
    .eq("id", id)
    .eq("alumno_id", alumnoId)
    .select("storage_path")
    .maybeSingle();
  if (!fila) return { ok: false, error: "Esa foto ya no existe." };

  await supabaseAdmin.storage.from(BUCKET_PROGRESO).remove([fila.storage_path]);
  revalidatePath("/entrenamientos/historial");
  return { ok: true };
}

/** El alumno elige si su profe puede ver sus fotos de progreso. */
export async function cambiarPrivacidadFotosAction(
  compartidas: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const alumnoId = await alumnoHabilitado();
  if (!alumnoId || !supabaseAdmin) return { ok: false, error: "Tu cuenta no puede cambiar esto en este momento." };
  if (typeof compartidas !== "boolean") return { ok: false, error: "Valor inválido." };

  const { error } = await supabaseAdmin
    .from("alumnos")
    .update({ fotos_progreso_compartidas: compartidas })
    .eq("id", alumnoId);
  if (error) {
    console.error("[progreso] cambiar privacidad:", error.message);
    return { ok: false, error: "No se pudo guardar. Probá de nuevo." };
  }

  revalidatePath("/entrenamientos/historial");
  revalidatePath("/entrenamientos/perfil");
  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}
