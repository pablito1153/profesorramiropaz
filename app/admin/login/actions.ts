"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { permitirPorIp, QUINCE_MINUTOS } from "@/lib/rate-limit";
import { obtenerErrorPassword } from "@/lib/password";

export type LoginState = { error: string } | undefined;

/** Ruta a la que puede volver el login tras autenticarse; solo dentro de /admin. */
function destinoSeguro(next: FormDataEntryValue | null): string {
  return typeof next === "string" && next.startsWith("/admin") ? next : "/admin";
}

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = destinoSeguro(formData.get("next"));

  if (!email || !password) {
    return { error: "Completá tu email y contraseña." };
  }

  // El login de admin es la puerta al panel entero (alta de alumnos, datos de
  // todos, envío de mails): es el que más barato sale proteger y más caro sale
  // dejar abierto a fuerza bruta.
  if (!(await permitirPorIp("login-admin", 10, QUINCE_MINUTOS))) {
    return { error: "Demasiados intentos. Esperá unos minutos y probá de nuevo." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "El login todavía no está configurado." };
  }

  const { error, data } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: "Email o contraseña incorrectos." };
  }

  const { data: admin } = await supabase.from("admins").select("id").eq("id", data.user.id).maybeSingle();

  if (!admin) {
    await supabase.auth.signOut();
    return { error: "Esta cuenta no tiene acceso de administrador." };
  }

  redirect(next);
}

export async function logout() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/admin/login");
}

export type CambiarPasswordState = { ok: true } | { ok: false; error: string } | undefined;

export async function cambiarPassword(
  _state: CambiarPasswordState,
  formData: FormData,
): Promise<CambiarPasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirmar = String(formData.get("confirmar") ?? "");

  const errorPassword = obtenerErrorPassword(password);
  if (errorPassword) return { ok: false, error: errorPassword };
  if (password !== confirmar) {
    return { ok: false, error: "Las contraseñas no coinciden." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado." };
  }

  // updateUser() actúa sobre el usuario de la sesión actual (la cookie ya
  // probó su identidad al loguearse), no hace falta pedir la contraseña vieja.
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { ok: false, error: "No pudimos cambiar la contraseña. Probá de nuevo." };
  }

  return { ok: true };
}
