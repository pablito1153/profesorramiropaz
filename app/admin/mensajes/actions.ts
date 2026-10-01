"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { esEstadoMensaje, esEstadoValido, esTipoMensaje } from "@/lib/mensajes-alumnos";

export type CambiarEstadoState = { ok: true } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Cambia el estado de un mensaje. Se lee primero el tipo para no dejar pasar un
 * estado que no le corresponde (aprobar un bug, resolver una sugerencia): el
 * `check` de la tabla también lo frena, pero acá el error sale con un texto
 * claro. Cualquier estado válido para ese tipo se puede poner en cualquier
 * momento, incluido volver a "nuevo".
 */
export async function cambiarEstadoMensajeAction(id: string, estado: string): Promise<CambiarEstadoState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!UUID.test(id)) return { ok: false, error: "El mensaje no es válido." };
  if (!esEstadoMensaje(estado)) return { ok: false, error: "Ese estado no existe." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Falta configurar Supabase." };

  const { data: fila, error: errorLectura } = await supabase
    .from("app_comentarios")
    .select("tipo")
    .eq("id", id)
    .maybeSingle();
  if (errorLectura || !fila) return { ok: false, error: "No se encontró el mensaje." };
  if (!esTipoMensaje(fila.tipo) || !esEstadoValido(fila.tipo, estado)) {
    return { ok: false, error: "Ese estado no corresponde a este tipo de mensaje." };
  }

  const { error } = await supabase.from("app_comentarios").update({ estado }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo cambiar el estado." };

  revalidatePath("/admin/mensajes");
  revalidatePath("/admin");
  return { ok: true };
}
