"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";

export type AccionSugerenciaState = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Rechaza una sugerencia (con nota opcional para el alumno). "Aceptar" no
 * tiene su propia acción: formalizarla pasa por completar el formulario de
 * receta en /admin/nutricion/nueva?sugerencia=<id>, que al guardar marca
 * esta fila como aceptada y la enlaza — ver guardarRecetaAction.
 */
export async function rechazarSugerenciaAction(id: string, nota: string): Promise<AccionSugerenciaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id)) return { ok: false, error: "La sugerencia no es válida." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabase
    .from("nutricion_sugerencias")
    .update({ estado: "rechazada", nota_admin: nota.trim() || null, revisada_en: new Date().toISOString() })
    .eq("id", id)
    .eq("estado", "pendiente"); // no pisa una que ya se resolvió por otra vía (ej. dos pestañas abiertas).

  if (error) return { ok: false, error: "No se pudo rechazar la sugerencia." };

  revalidatePath("/admin/nutricion/sugerencias");
  return { ok: true };
}
