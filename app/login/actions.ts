"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string } | undefined;

/** Ruta a la que puede volver el login tras autenticarse; solo la propia sección de alumnos. */
function destinoSeguro(next: FormDataEntryValue | null): string {
  return typeof next === "string" && next.startsWith("/entrenamientos") ? next : "/entrenamientos";
}

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = destinoSeguro(formData.get("next"));

  if (!email || !password) {
    return { error: "Completá tu email y contraseña." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { error: "El login todavía no está configurado. Escribile a Rami." };
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: "Email o contraseña incorrectos." };
  }

  redirect(next);
}

export async function logout() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}
