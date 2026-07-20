import "server-only";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";
import { generarPassword } from "./password";

export type Admin = { id: string; nombre: string; email: string };

/** El admin logueado en la sesión actual, o null si no hay sesión, no es admin, o Supabase no está configurado. */
export async function getAdminActual(): Promise<Admin | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase.from("admins").select("id, nombre, email").eq("id", user.id).maybeSingle();
  return data ?? null;
}

export async function listarAdmins(): Promise<Admin[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.from("admins").select("id, nombre, email").order("nombre");
  return data ?? [];
}

/**
 * Da de alta un admin: crea el usuario en Supabase Auth (o reusa uno
 * existente si el email ya está registrado, ej. porque también es alumno)
 * y su fila en `admins`. Devuelve la contraseña para pasarle a la persona.
 */
export async function crearAdmin(
  nombre: string,
  email: string,
  passwordDeseada?: string,
): Promise<{ password: string }> {
  if (!supabaseAdmin) {
    throw new Error("Falta SUPABASE_SERVICE_ROLE_KEY en .env.local.");
  }

  const password = passwordDeseada || generarPassword();

  const { data: existentes } = await supabaseAdmin.auth.admin.listUsers();
  const usuarioExistente = existentes?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  let userId: string;

  if (usuarioExistente) {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(usuarioExistente.id, {
      password,
      user_metadata: { ...usuarioExistente.user_metadata, nombre },
    });
    if (error) throw new Error(error.message);
    userId = usuarioExistente.id;
  } else {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nombre },
    });
    if (error || !data.user) throw new Error(error?.message ?? "No se pudo crear el usuario.");
    userId = data.user.id;
  }

  const { error: errorPerfil } = await supabaseAdmin
    .from("admins")
    .upsert({ id: userId, nombre, email: email.toLowerCase() });
  if (errorPerfil) {
    throw new Error(errorPerfil.message);
  }

  return { password };
}

export async function eliminarAdmin(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("admins").delete().eq("id", id);
  if (error) return { error: "No se pudo quitar el acceso de administrador." };

  return { ok: true };
}
