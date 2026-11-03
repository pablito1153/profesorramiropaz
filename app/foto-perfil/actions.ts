"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { getAlumnoActual } from "@/lib/alumnos";
import { guardarFotoPerfil, quitarFotoPerfil, type ResultadoFotoPerfil } from "@/lib/fotos-perfil-server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Foto de perfil de quien está logueado: el alumno desde su Perfil, el admin
 * desde su menú. El id sale siempre de la sesión, nunca del cliente.
 */

/** Sólo un alumno activo con fila en `alumnos` (`getAlumnoActual` le inventa uno a cualquier usuario sin fila). */
async function alumnoHabilitado(): Promise<string | null> {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo || !supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("alumnos").select("id, activo").eq("id", alumno.id).maybeSingle();
  return data?.activo ? data.id : null;
}

function revalidarAlumno() {
  revalidatePath("/entrenamientos", "layout");
  revalidatePath("/nutricion", "layout");
}

export async function subirFotoPerfilAlumnoAction(formData: FormData): Promise<ResultadoFotoPerfil> {
  const id = await alumnoHabilitado();
  if (!id) return { ok: false, error: "Tu cuenta no puede cambiar la foto en este momento." };
  const resultado = await guardarFotoPerfil("alumnos", id, formData.get("imagen"));
  if (resultado.ok) revalidarAlumno();
  return resultado;
}

export async function quitarFotoPerfilAlumnoAction(): Promise<ResultadoFotoPerfil> {
  const id = await alumnoHabilitado();
  if (!id) return { ok: false, error: "Tu cuenta no puede cambiar la foto en este momento." };
  const resultado = await quitarFotoPerfil("alumnos", id);
  if (resultado.ok) revalidarAlumno();
  return resultado;
}

export async function subirFotoPerfilAdminAction(formData: FormData): Promise<ResultadoFotoPerfil> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await guardarFotoPerfil("admins", admin.id, formData.get("imagen"));
  if (resultado.ok) revalidatePath("/admin", "layout");
  return resultado;
}

export async function quitarFotoPerfilAdminAction(): Promise<ResultadoFotoPerfil> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await quitarFotoPerfil("admins", admin.id);
  if (resultado.ok) revalidatePath("/admin", "layout");
  return resultado;
}
