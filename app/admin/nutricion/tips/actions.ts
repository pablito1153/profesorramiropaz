"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { slugDesdeTitulo, slugLibre } from "@/lib/ficha-suplemento";
import { esWebp, MAX_IMAGEN_NUTRICION_BYTES } from "@/lib/imagen-webp";
import { BUCKET_NUTRICION, urlFirmada } from "@/lib/nutricion";
import type { EstadoTip } from "@/lib/nutricion-tips";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIA_TIPS_OBJETIVO, esSeccionTip } from "@/lib/tips";

export type ResultadoTip =
  | {
      ok: true;
      id?: string;
      /** Sólo Suplementación: lo que quedó guardado, para refrescar la lista sin recargar. */
      slug?: string | null;
      imagenPath?: string | null;
      imagenUrl?: string | null;
    }
  | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ESTADOS: EstadoTip[] = ["borrador", "publicada"];

function revalidarTips() {
  revalidatePath("/admin/nutricion/tips");
  revalidatePath("/nutricion");
  revalidatePath("/nutricion/suplementacion");
  revalidatePath("/nutricion/suplementacion/[slug]", "page");
  revalidatePath("/nutricion/objetivos/[slug]", "page");
}

export async function guardarTipAction(formData: FormData): Promise<ResultadoTip> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const idRecibido = String(formData.get("id") ?? "").trim();
  const esNuevo = !idRecibido;
  if (!esNuevo && !UUID.test(idRecibido)) return { ok: false, error: "El tip no es válido." };
  // El id se decide acá también para los nuevos: la imagen se sube antes de
  // crear la fila y su ruta lo lleva.
  const id = esNuevo ? crypto.randomUUID() : idRecibido;

  const seccion = formData.get("seccion");
  if (!esSeccionTip(seccion)) return { ok: false, error: "La sección no es válida." };
  const esFicha = seccion === "suplementacion";

  // Los tips de un objetivo no se agrupan por categoría: va la fija. En las
  // otras secciones `objetivo_id` tiene que quedar vacío (check de la tabla).
  const objetivoId = String(formData.get("objetivoId") ?? "").trim();
  if (seccion === "objetivo" && !UUID.test(objetivoId)) return { ok: false, error: "Elegí un objetivo." };
  const categoria =
    seccion === "objetivo" ? CATEGORIA_TIPS_OBJETIVO : String(formData.get("categoria") ?? "").trim();
  const titulo = String(formData.get("titulo") ?? "").trim();
  const contenido = String(formData.get("contenido") ?? "").trim();
  const estado = String(formData.get("estado") ?? "borrador") as EstadoTip;
  const orden = Number(formData.get("orden") ?? 0);
  if (categoria.length < 2) return { ok: false, error: "La categoría debe tener al menos 2 caracteres." };
  if (titulo.length < 3) return { ok: false, error: "El título debe tener al menos 3 caracteres." };
  if (contenido.length < 10) return { ok: false, error: "Agregá un contenido un poco más completo." };
  if (!ESTADOS.includes(estado)) return { ok: false, error: "El estado no es válido." };
  if (!Number.isFinite(orden) || orden < 0) return { ok: false, error: "El orden no es válido." };

  // Fichas de Suplementación: slug fijo (se decide al crearla y no cambia con
  // el título, así un link ya compartido sigue andando) e imagen opcional.
  let slug: string | null = null;
  let imagenAnterior: string | null = null;
  if (esFicha) {
    if (!esNuevo) {
      const { data: anterior, error } = await supabase
        .from("nutricion_tips")
        .select("slug, imagen_path")
        .eq("id", id)
        .maybeSingle();
      if (error || !anterior) return { ok: false, error: "La ficha que querés editar ya no existe." };
      slug = anterior.slug;
      imagenAnterior = anterior.imagen_path;
    }
    if (!slug) {
      const { data: usados } = await supabase.from("nutricion_tips").select("slug").eq("seccion", "suplementacion");
      slug = slugLibre(
        slugDesdeTitulo(titulo),
        new Set((usados ?? []).map((fila: { slug: string | null }) => fila.slug).filter((s): s is string => !!s)),
      );
    }
  }

  let imagenPath = esFicha && formData.get("quitarImagen") !== "true" ? imagenAnterior : null;
  let imagenNueva: string | null = null;
  const archivo = formData.get("imagen");
  if (esFicha && archivo instanceof Blob && archivo.size > 0) {
    if (archivo.size > MAX_IMAGEN_NUTRICION_BYTES) return { ok: false, error: "La imagen supera el límite de 3 MB." };
    if (archivo.type !== "image/webp" || !(await esWebp(archivo))) {
      return { ok: false, error: "La imagen no tiene un formato WebP válido." };
    }
    imagenNueva = `${admin.id}/suplementos/${id}/${crypto.randomUUID()}.webp`;
    const { error: errorSubida } = await supabase.storage
      .from(BUCKET_NUTRICION)
      .upload(imagenNueva, archivo, { contentType: "image/webp", upsert: false });
    if (errorSubida) return { ok: false, error: "No se pudo subir la imagen." };
    imagenPath = imagenNueva;
  }

  const datos = {
    seccion,
    objetivo_id: seccion === "objetivo" ? objetivoId : null,
    categoria,
    titulo,
    contenido,
    estado,
    orden,
    ...(esFicha ? { slug, imagen_path: imagenPath } : {}),
  };

  const { error } = esNuevo
    ? await supabase.from("nutricion_tips").insert({ id, ...datos })
    : await supabase
        .from("nutricion_tips")
        .update({ ...datos, updated_at: new Date().toISOString() })
        .eq("id", id);
  if (error) {
    console.error(`[nutricion-tips] ${esNuevo ? "crear" : "actualizar"}:`, error.message);
    // La fila no cambió: la imagen recién subida quedaría huérfana.
    if (imagenNueva) await supabase.storage.from(BUCKET_NUTRICION).remove([imagenNueva]);
    return { ok: false, error: esNuevo ? "No se pudo crear el tip." : "No se pudo guardar el tip." };
  }

  if (imagenAnterior && imagenAnterior !== imagenPath) {
    await supabase.storage.from(BUCKET_NUTRICION).remove([imagenAnterior]);
  }

  revalidarTips();
  if (!esFicha) return { ok: true, id };
  return { ok: true, id, slug, imagenPath, imagenUrl: await urlFirmada(supabase, imagenPath) };
}

export async function cambiarEstadoTipAction(id: string, estado: EstadoTip): Promise<ResultadoTip> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id) || !ESTADOS.includes(estado)) return { ok: false, error: "Datos inválidos." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase
    .from("nutricion_tips")
    .update({ estado, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: "No se pudo cambiar el estado." };

  revalidarTips();
  return { ok: true };
}

export async function eliminarTipAction(id: string): Promise<ResultadoTip> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id)) return { ok: false, error: "El tip no es válido." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: tip } = await supabase.from("nutricion_tips").select("imagen_path").eq("id", id).maybeSingle();

  const { error } = await supabase.from("nutricion_tips").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar el tip." };

  if (tip?.imagen_path) await supabase.storage.from(BUCKET_NUTRICION).remove([tip.imagen_path]);

  revalidarTips();
  return { ok: true };
}
