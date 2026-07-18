import "server-only";
import { randomInt } from "crypto";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";

export type Alumno = { id: string; nombre: string; email: string };

const SIN_AMBIGUOS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";

/** Contraseña temporal legible, sin caracteres fáciles de confundir (0/O, 1/l/I). */
function generarPassword(longitud = 10): string {
  let out = "";
  for (let i = 0; i < longitud; i++) out += SIN_AMBIGUOS[randomInt(SIN_AMBIGUOS.length)];
  return out;
}

/** El alumno logueado en la sesión actual, o null si no hay sesión o Supabase no está configurado. */
export async function getAlumnoActual(): Promise<Alumno | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("alumnos")
    .select("id, nombre, email")
    .eq("id", user.id)
    .maybeSingle();

  return data ?? { id: user.id, nombre: user.email ?? "Alumno", email: user.email ?? "" };
}

/**
 * Da de alta un alumno: crea el usuario en Supabase Auth (con clave
 * service_role, ignora RLS) y su fila en `alumnos`. Devuelve la
 * contraseña temporal generada para que el admin se la pase al alumno.
 */
export async function crearAlumno(nombre: string, email: string): Promise<{ password: string }> {
  if (!supabaseAdmin) {
    throw new Error(
      "Falta SUPABASE_SERVICE_ROLE_KEY en .env.local — ver SUPABASE_SETUP.md, sección 3.",
    );
  }

  const password = generarPassword();

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombre },
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? "No se pudo crear el usuario.");
  }

  const { error: errorPerfil } = await supabaseAdmin
    .from("alumnos")
    .insert({ id: data.user.id, nombre, email });
  if (errorPerfil) {
    // El usuario de Auth ya se creó pero el perfil falló: deshacer para no dejar cuentas huérfanas.
    await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    throw new Error(errorPerfil.message);
  }

  return { password };
}
