"use server";

import { createClient } from "@/lib/supabase/server";
import { permitir, UN_MINUTO } from "@/lib/rate-limit";

export type EnviarSugerenciaState = { ok: true } | { ok: false; error: string };

/**
 * Guarda una sugerencia de receta de un alumno. Solo nombre + al menos un
 * ingrediente son obligatorios (los pasos son opcionales, "si quiere poner
 * la preparación mejor"); el resto (descripción, categorías, objetivos,
 * imagen) los define el profe recién si la formaliza como receta real.
 */
export async function enviarSugerenciaAction(
  nombre: string,
  ingredientes: string[],
  pasos: string[],
): Promise<EnviarSugerenciaState> {
  const nombreLimpio = nombre.trim();
  const ingredientesLimpios = ingredientes.map((i) => i.trim()).filter(Boolean);
  const pasosLimpios = pasos.map((p) => p.trim()).filter(Boolean);

  if (nombreLimpio.length < 3) return { ok: false, error: "Escribí el nombre de la receta." };
  if (ingredientesLimpios.length === 0) return { ok: false, error: "Agregá al menos un ingrediente." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  // Sin esto, tocar "Enviar" repetido manda la misma sugerencia varias veces
  // y le llena la bandeja al profe de duplicados por accidente (o a propósito).
  if (!(await permitir(`sugerencia-receta:alumno:${user.id}`, 1, UN_MINUTO))) {
    return { ok: false, error: "Ya mandaste una sugerencia hace poco. Esperá un minuto y probá de nuevo." };
  }

  const { error } = await supabase.from("nutricion_sugerencias").insert({
    alumno_id: user.id,
    nombre: nombreLimpio,
    ingredientes: ingredientesLimpios,
    pasos: pasosLimpios,
  });
  if (error) {
    console.error("[nutricion] enviar sugerencia:", error.message);
    return { ok: false, error: "No se pudo enviar la sugerencia. Probá de nuevo." };
  }

  return { ok: true };
}
