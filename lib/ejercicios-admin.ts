import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export type MediaEjercicio = { id: string; tipo: "imagen" | "video"; url: string; orden: number };
export type EjercicioConMedia = { id: string; nombre: string; media: MediaEjercicio[] };

const BUCKET = "ejercicio-media";
const MAX_MEDIA_POR_EJERCICIO = 4;

function urlPublica(path: string): string {
  return supabaseAdmin!.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function listarEjerciciosConMedia(): Promise<EjercicioConMedia[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, ejercicio_media(id, tipo, storage_path, orden)")
    .order("nombre");

  return (data ?? []).map((row) => {
    const r = row as {
      id: string;
      nombre: string;
      ejercicio_media: { id: string; tipo: "imagen" | "video"; storage_path: string; orden: number }[] | null;
    };
    return {
      id: r.id,
      nombre: r.nombre,
      media: (r.ejercicio_media ?? [])
        .map((m) => ({ id: m.id, tipo: m.tipo, url: urlPublica(m.storage_path), orden: m.orden }))
        .sort((a, b) => a.orden - b.orden),
    };
  });
}

export async function crearEjercicio(nombre: string): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin.from("ejercicios").insert({ nombre }).select("id").single();
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe un ejercicio con ese nombre." : "No se pudo crear el ejercicio.",
    };
  }
  return { id: data.id };
}

export async function renombrarEjercicio(
  id: string,
  nombre: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("ejercicios").update({ nombre }).eq("id", id);
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe un ejercicio con ese nombre." : "No se pudo renombrar.",
    };
  }
  return { ok: true };
}

export async function eliminarEjercicio(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: media } = await supabaseAdmin
    .from("ejercicio_media")
    .select("storage_path")
    .eq("ejercicio_id", id);

  const { error } = await supabaseAdmin.from("ejercicios").delete().eq("id", id);
  if (error) {
    return { error: "No se pudo eliminar: puede estar usado en alguna rutina o sesión ya registrada." };
  }

  if (media && media.length > 0) {
    await supabaseAdmin.storage.from(BUCKET).remove(media.map((m) => m.storage_path));
  }
  return { ok: true };
}

export async function agregarMedia(
  ejercicioId: string,
  tipo: "imagen" | "video",
  archivo: Blob,
  extension: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { count } = await supabaseAdmin
    .from("ejercicio_media")
    .select("*", { count: "exact", head: true })
    .eq("ejercicio_id", ejercicioId);
  if ((count ?? 0) >= MAX_MEDIA_POR_EJERCICIO) {
    return { error: `Ya hay ${MAX_MEDIA_POR_EJERCICIO} archivos cargados para este ejercicio (el máximo).` };
  }

  const path = `${ejercicioId}/${crypto.randomUUID()}.${extension}`;
  const { error: errorSubida } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, archivo, { contentType: tipo === "imagen" ? "image/webp" : "video/mp4" });
  if (errorSubida) return { error: "No se pudo subir el archivo." };

  const { data: existentes } = await supabaseAdmin
    .from("ejercicio_media")
    .select("orden")
    .eq("ejercicio_id", ejercicioId)
    .order("orden", { ascending: false })
    .limit(1);
  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error: errorInsert } = await supabaseAdmin.from("ejercicio_media").insert({
    ejercicio_id: ejercicioId,
    tipo,
    storage_path: path,
    orden: siguienteOrden,
  });
  if (errorInsert) {
    await supabaseAdmin.storage.from(BUCKET).remove([path]);
    return { error: "No se pudo guardar el archivo." };
  }

  return { ok: true };
}

export async function eliminarMedia(mediaId: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: fila } = await supabaseAdmin
    .from("ejercicio_media")
    .select("storage_path")
    .eq("id", mediaId)
    .single();
  if (!fila) return { error: "No se encontró el archivo." };

  const { error } = await supabaseAdmin.from("ejercicio_media").delete().eq("id", mediaId);
  if (error) return { error: "No se pudo eliminar." };

  await supabaseAdmin.storage.from(BUCKET).remove([fila.storage_path]);
  return { ok: true };
}
