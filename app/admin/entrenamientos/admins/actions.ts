"use server";

import { revalidatePath } from "next/cache";
import { crearAdmin, eliminarAdmin, getAdminActual, listarAdmins } from "@/lib/admin-auth";

export async function listarAdminsAction() {
  if (!(await getAdminActual())) return [];
  return listarAdmins();
}

export type CrearAdminState =
  | { ok: true; nombre: string; email: string; password: string }
  | { ok: false; error: string }
  | undefined;

export async function crearAdminAction(
  _state: CrearAdminState,
  formData: FormData,
): Promise<CrearAdminState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!nombre || !email) {
    return { ok: false, error: "Completá nombre y email." };
  }

  try {
    const { password } = await crearAdmin(nombre, email);
    revalidatePath("/admin/entrenamientos/admins");
    return { ok: true, nombre, email, password };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el administrador.",
    };
  }
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function eliminarAdminAction(id: string): Promise<AccionState> {
  const adminActual = await getAdminActual();
  if (!adminActual) return { ok: false, error: "No autorizado." };
  if (adminActual.id === id) {
    return { ok: false, error: "No podés quitarte tu propio acceso." };
  }

  const admins = await listarAdmins();
  if (admins.length <= 1) {
    return { ok: false, error: "Tiene que quedar al menos un administrador." };
  }

  const resultado = await eliminarAdmin(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/admins");
  return { ok: true };
}
