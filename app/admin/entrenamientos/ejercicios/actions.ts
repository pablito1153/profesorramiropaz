"use server";

import { revalidatePath } from "next/cache";
import {
  agregarMedia,
  crearEjercicio,
  eliminarEjercicio,
  eliminarMedia,
  listarEjerciciosConMedia,
  renombrarEjercicio,
} from "@/lib/ejercicios-admin";

export async function listarEjerciciosConMediaAction() {
  return listarEjerciciosConMedia();
}

export type CrearEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function crearEjercicioAction(
  _state: CrearEjercicioState,
  formData: FormData,
): Promise<CrearEjercicioState> {
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { ok: false, error: "Escribí un nombre." };

  const resultado = await crearEjercicio(nombre);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  return { ok: true };
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function renombrarEjercicioAction(id: string, nombre: string): Promise<AccionState> {
  const resultado = await renombrarEjercicio(id, nombre);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  return { ok: true };
}

export async function eliminarEjercicioAction(id: string): Promise<AccionState> {
  const resultado = await eliminarEjercicio(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  return { ok: true };
}

export async function subirMediaAction(formData: FormData): Promise<AccionState> {
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  const extension = String(formData.get("extension") ?? "");
  const archivo = formData.get("archivo");

  if (!ejercicioId || (tipo !== "imagen" && tipo !== "video") || !(archivo instanceof Blob)) {
    return { ok: false, error: "Faltan datos." };
  }

  const resultado = await agregarMedia(ejercicioId, tipo, archivo, extension || (tipo === "imagen" ? "webp" : "mp4"));
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/entrenamientos");
  return { ok: true };
}

export async function eliminarMediaAction(mediaId: string): Promise<AccionState> {
  const resultado = await eliminarMedia(mediaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/entrenamientos");
  return { ok: true };
}
