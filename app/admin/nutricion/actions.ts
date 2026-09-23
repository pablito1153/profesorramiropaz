"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { BUCKET_NUTRICION, type EstadoReceta } from "@/lib/nutricion";
import { createClient } from "@/lib/supabase/server";
import { leerIngredientesFormulario } from "@/lib/ingredientes";

export type ResultadoReceta =
  | { ok: true; id?: string; aviso?: string }
  | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_IMAGEN_BYTES = 3 * 1024 * 1024;

function leerLista(formData: FormData, clave: string): string[] {
  try {
    const valor = JSON.parse(String(formData.get(clave) ?? "[]"));
    if (!Array.isArray(valor)) return [];
    return valor.map(String).map((item) => item.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function crearSlug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72) || "receta";
}

async function esWebp(archivo: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await archivo.slice(0, 12).arrayBuffer());
  return (
    bytes.length === 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  );
}

function revalidarNutricion() {
  revalidatePath("/admin/nutricion");
  revalidatePath("/nutricion");
}

export async function guardarRecetaAction(formData: FormData): Promise<ResultadoReceta> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const idRecibido = String(formData.get("id") ?? "").trim();
  const esNueva = !idRecibido;
  if (!esNueva && !UUID.test(idRecibido)) return { ok: false, error: "La receta no es válida." };

  const id = esNueva ? crypto.randomUUID() : idRecibido;
  const nombre = String(formData.get("nombre") ?? "").trim();
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const estado = String(formData.get("estado") ?? "borrador") as EstadoReceta;
  const objetivoIds = leerLista(formData, "objetivos").filter((valor) => UUID.test(valor));
  const categoriaIds = leerLista(formData, "categorias").filter((valor) => UUID.test(valor));
  const etiquetaIds = leerLista(formData, "etiquetas").filter((valor) => UUID.test(valor));
  let ingredientesCrudos: unknown = [];
  try {
    ingredientesCrudos = JSON.parse(String(formData.get("ingredientes") ?? "[]"));
  } catch {
    ingredientesCrudos = [];
  }
  const lecturaIngredientes = leerIngredientesFormulario(ingredientesCrudos);
  const pasos = leerLista(formData, "pasos");
  const videoUrl = String(formData.get("videoUrl") ?? "").trim() || null;

  if (nombre.length < 3) return { ok: false, error: "El nombre debe tener al menos 3 caracteres." };
  if (descripcion.length < 10) return { ok: false, error: "Agregá una descripción un poco más completa." };
  if (!(["borrador", "publicada"] as string[]).includes(estado)) {
    return { ok: false, error: "El estado no es válido." };
  }
  if (videoUrl && !/^https?:\/\//i.test(videoUrl)) {
    return { ok: false, error: "El link del video tiene que empezar con http:// o https://" };
  }
  if (objetivoIds.length === 0) return { ok: false, error: "Elegí al menos un objetivo." };
  if (categoriaIds.length === 0) return { ok: false, error: "Elegí al menos una categoría." };
  if (!lecturaIngredientes.ok) return { ok: false, error: lecturaIngredientes.error };
  const ingredientes = lecturaIngredientes.ingredientes;
  if (ingredientes.length === 0) return { ok: false, error: "Agregá al menos un ingrediente." };
  if (pasos.length === 0) return { ok: false, error: "Agregá al menos un paso de preparación." };

  let slug = crearSlug(nombre);
  let imagenAnterior: string | null = null;

  if (esNueva) {
    const { data: slugExistente } = await supabase
      .from("nutricion_recetas")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (slugExistente) slug = `${slug}-${id.slice(0, 8)}`;
  } else {
    const { data: anterior, error } = await supabase
      .from("nutricion_recetas")
      .select("slug, imagen_path")
      .eq("id", id)
      .maybeSingle();
    if (error || !anterior) return { ok: false, error: "La receta que querés editar ya no existe." };
    slug = anterior.slug;
    imagenAnterior = anterior.imagen_path;
  }

  const quitarImagen = formData.get("quitarImagen") === "true";
  const archivo = formData.get("imagen");
  let imagenPath = quitarImagen ? null : imagenAnterior;
  let imagenNueva: string | null = null;

  if (archivo instanceof Blob && archivo.size > 0) {
    if (archivo.size > MAX_IMAGEN_BYTES) {
      return { ok: false, error: "La imagen supera el límite de 3 MB." };
    }
    if (archivo.type !== "image/webp" || !(await esWebp(archivo))) {
      return { ok: false, error: "La imagen no tiene un formato WebP válido." };
    }

    imagenNueva = `${admin.id}/${id}/${crypto.randomUUID()}.webp`;
    const { error: errorSubida } = await supabase.storage
      .from(BUCKET_NUTRICION)
      .upload(imagenNueva, archivo, { contentType: "image/webp", upsert: false });
    if (errorSubida) return { ok: false, error: "No se pudo subir la imagen." };
    imagenPath = imagenNueva;
  }

  const { error } = await supabase.rpc("guardar_nutricion_receta", {
    p_id: id,
    p_es_nueva: esNueva,
    p_slug: slug,
    p_nombre: nombre,
    p_descripcion: descripcion,
    p_imagen_path: imagenPath,
    p_video_url: videoUrl,
    p_estado: estado,
    p_objetivo_ids: objetivoIds,
    p_categoria_ids: categoriaIds,
    p_etiqueta_ids: etiquetaIds,
    p_ingredientes: ingredientes,
    p_pasos: pasos,
  });

  if (error) {
    if (imagenNueva) await supabase.storage.from(BUCKET_NUTRICION).remove([imagenNueva]);
    console.error("[nutricion] guardar receta:", error.message);
    return {
      ok: false,
      error: error.code === "23505" ? "Ya existe una receta con ese nombre." : "No se pudo guardar la receta.",
    };
  }

  if (imagenAnterior && imagenAnterior !== imagenPath) {
    await supabase.storage.from(BUCKET_NUTRICION).remove([imagenAnterior]);
  }

  // Viene de "Formalizar" una sugerencia (ver FormularioReceta): la receta ya
  // se creó bien, así que un fallo acá no debería impedir terminar el
  // guardado — a lo sumo la sugerencia queda pendiente y se puede formalizar
  // de nuevo (el segundo intento crearía una receta duplicada, pero eso el
  // admin lo nota enseguida en la biblioteca).
  const sugerenciaId = String(formData.get("sugerenciaId") ?? "").trim();
  if (sugerenciaId && UUID.test(sugerenciaId)) {
    const { error: errorSugerencia } = await supabase
      .from("nutricion_sugerencias")
      .update({ estado: "aceptada", receta_id: id, revisada_en: new Date().toISOString() })
      .eq("id", sugerenciaId)
      .eq("estado", "pendiente");
    if (errorSugerencia) {
      console.error("[nutricion] marcar sugerencia aceptada:", errorSugerencia.message);
    }
  }

  revalidarNutricion();
  revalidatePath("/admin/nutricion/sugerencias");
  return { ok: true, id };
}

export async function cambiarEstadoRecetaAction(
  id: string,
  estado: EstadoReceta,
): Promise<ResultadoReceta> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id) || !(["borrador", "publicada"] as string[]).includes(estado)) {
    return { ok: false, error: "Datos inválidos." };
  }

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase
    .from("nutricion_recetas")
    .update({ estado, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "No se pudo cambiar el estado." };

  revalidarNutricion();
  return { ok: true };
}

export async function eliminarRecetaAction(id: string): Promise<ResultadoReceta> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id)) return { ok: false, error: "La receta no es válida." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: receta, error: errorLectura } = await supabase
    .from("nutricion_recetas")
    .select("imagen_path")
    .eq("id", id)
    .maybeSingle();
  if (errorLectura || !receta) return { ok: false, error: "La receta ya no existe." };

  const { error } = await supabase.from("nutricion_recetas").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar la receta." };

  if (receta.imagen_path) {
    await supabase.storage.from(BUCKET_NUTRICION).remove([receta.imagen_path]);
  }

  revalidarNutricion();
  return { ok: true };
}
