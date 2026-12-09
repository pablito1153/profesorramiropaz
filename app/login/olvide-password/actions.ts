"use server";

import { createClient } from "@/lib/supabase/server";
import { permitirPorIp, UNA_HORA } from "@/lib/rate-limit";
import { esCorreoDeControl } from "@/lib/alumnos-control";

export type OlvidePasswordState = { ok: true } | { ok: false; error: string } | undefined;

export async function pedirRecuperacion(
  _state: OlvidePasswordState,
  formData: FormData,
): Promise<OlvidePasswordState> {
  const email = String(formData.get("email") ?? "").trim();

  if (!email) {
    return { ok: false, error: "Escribí tu email." };
  }

  // Cada llamada dispara un mail desde el servidor de Supabase (que en el plan
  // gratuito tiene una cuota baja): sin tope, alguien puede agotarla y dejar a
  // los alumnos sin poder recuperar la contraseña, además de spamear casillas.
  if (!(await permitirPorIp("recuperar-password", 3, UNA_HORA))) {
    return { ok: false, error: "Pediste el link varias veces. Esperá un rato y probá de nuevo." };
  }

  // Los correos de relleno de los alumnos de control no tienen acceso que
  // recuperar ni casilla que reciba el link: ni se le pide a Supabase. La
  // respuesta es la misma que siempre, para no delatar nada.
  if (esCorreoDeControl(email)) return { ok: true };

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado. Escribile a Rami." };
  }

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000")
  ).replace(/\/$/, "");

  // Respuesta siempre genérica: no confirmamos ni negamos si el mail
  // corresponde a una cuenta (evita filtrar qué mails son alumnos).
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/entrenamientos/actualizar-password`,
  });

  return { ok: true };
}
