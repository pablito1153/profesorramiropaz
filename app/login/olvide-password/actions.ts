"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type OlvidePasswordState = { ok: true } | { ok: false; error: string } | undefined;

export async function pedirRecuperacion(
  _state: OlvidePasswordState,
  formData: FormData,
): Promise<OlvidePasswordState> {
  const email = String(formData.get("email") ?? "").trim();

  if (!email) {
    return { ok: false, error: "Escribí tu email." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado. Escribile a Rami." };
  }

  const origin = (await headers()).get("origin");

  // Respuesta siempre genérica: no confirmamos ni negamos si el mail
  // corresponde a una cuenta (evita filtrar qué mails son alumnos).
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/entrenamientos/actualizar-password`,
  });

  return { ok: true };
}
