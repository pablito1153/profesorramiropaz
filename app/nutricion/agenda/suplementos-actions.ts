"use server";

import { createClient } from "@/lib/supabase/server";
import type { SuplementoRutina } from "@/lib/suplementos-alumno";

export type AgregarSuplementoState =
  | { ok: true; suplemento: SuplementoRutina }
  | { ok: false; error: string };

/**
 * Suma un suplemento a la rutina del alumno logueado. `alumno_id` sale de la
 * sesión, nunca del cliente; la policy de INSERT valida que la ficha sea de
 * Suplementación y esté publicada.
 */
export async function agregarSuplementoAction(tipId: string, nota: string): Promise<AgregarSuplementoState> {
  if (!tipId) return { ok: false, error: "Falta el suplemento." };
  const notaLimpia = nota.trim();
  if (notaLimpia.length > 60) return { ok: false, error: "La nota puede tener hasta 60 caracteres." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  const { data, error } = await supabase
    .from("nutricion_suplementos_alumno")
    .insert({ alumno_id: user.id, tip_id: tipId, nota: notaLimpia || null })
    .select("id, tip_id, nota")
    .single();

  if (error || !data) {
    if (error?.code === "23505") return { ok: false, error: "Ese suplemento ya está en tu rutina." };
    return { ok: false, error: "No se pudo agregar el suplemento." };
  }
  return { ok: true, suplemento: { id: data.id, tipId: data.tip_id, nota: data.nota } };
}

export type QuitarSuplementoState = { ok: true } | { ok: false; error: string };

/** Saca un suplemento de la rutina. RLS garantiza que sólo se puede borrar uno propio. */
export async function quitarSuplementoAction(id: string): Promise<QuitarSuplementoState> {
  if (!id) return { ok: false, error: "Falta el suplemento a quitar." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const { error } = await supabase.from("nutricion_suplementos_alumno").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo quitar el suplemento." };
  return { ok: true };
}
