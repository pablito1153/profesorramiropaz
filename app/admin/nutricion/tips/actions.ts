"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import type { EstadoTip } from "@/lib/nutricion-tips";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIA_TIPS_OBJETIVO, esSeccionTip } from "@/lib/tips";

export type ResultadoTip = { ok: true; id?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ESTADOS: EstadoTip[] = ["borrador", "publicada"];

function revalidarTips() {
  revalidatePath("/admin/nutricion/tips");
  revalidatePath("/nutricion");
  revalidatePath("/nutricion/suplementacion");
  revalidatePath("/nutricion/objetivos/[slug]", "page");
}

export async function guardarTipAction(formData: FormData): Promise<ResultadoTip> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const idRecibido = String(formData.get("id") ?? "").trim();
  const esNuevo = !idRecibido;
  if (!esNuevo && !UUID.test(idRecibido)) return { ok: false, error: "El tip no es válido." };

  const seccion = formData.get("seccion");
  if (!esSeccionTip(seccion)) return { ok: false, error: "La sección no es válida." };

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

  const datos = {
    seccion,
    objetivo_id: seccion === "objetivo" ? objetivoId : null,
    categoria,
    titulo,
    contenido,
    estado,
    orden,
  };

  if (esNuevo) {
    const { data, error } = await supabase.from("nutricion_tips").insert(datos).select("id").single();
    if (error) {
      console.error("[nutricion-tips] crear:", error.message);
      return { ok: false, error: "No se pudo crear el tip." };
    }
    revalidarTips();
    return { ok: true, id: data.id };
  }

  const { error } = await supabase
    .from("nutricion_tips")
    .update({ ...datos, updated_at: new Date().toISOString() })
    .eq("id", idRecibido);
  if (error) {
    console.error("[nutricion-tips] actualizar:", error.message);
    return { ok: false, error: "No se pudo guardar el tip." };
  }
  revalidarTips();
  return { ok: true, id: idRecibido };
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

  const { error } = await supabase.from("nutricion_tips").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar el tip." };

  revalidarTips();
  return { ok: true };
}
