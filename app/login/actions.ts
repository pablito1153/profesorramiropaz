"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { destinoLogin } from "@/lib/destino-login";
import { permitirPorIp, QUINCE_MINUTOS } from "@/lib/rate-limit";

export type LoginState = { error: string } | undefined;

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = destinoLogin(formData.get("next"));

  if (!email || !password) {
    return { error: "Completá tu email y contraseña." };
  }

  // Sin esto, nada impide probar contraseñas en masa contra las cuentas de
  // alumnos: el login es público y las credenciales iniciales las genera el
  // admin, así que muchas siguen siendo la temporal que se mandó por mail.
  if (!(await permitirPorIp("login-alumno", 10, QUINCE_MINUTOS))) {
    return { error: "Demasiados intentos. Esperá unos minutos y probá de nuevo." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "El login todavía no está configurado. Escribile a Rami." };
  }

  const { error, data } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: "Email o contraseña incorrectos." };
  }

  const { data: alumno } = await supabase
    .from("alumnos")
    .select("activo, es_control")
    .eq("id", data.user.id)
    .maybeSingle();

  // Un alumno de control no puede llegar acá (su cuenta está bloqueada en
  // Auth), pero si llegara, no entra.
  if (alumno?.es_control) {
    await supabase.auth.signOut();
    return { error: "Email o contraseña incorrectos." };
  }

  if (alumno && !alumno.activo) {
    await supabase.auth.signOut();
    return { error: "Tu cuenta fue dada de baja. Consultá con el profe." };
  }

  redirect(next);
}

export async function logout() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}
