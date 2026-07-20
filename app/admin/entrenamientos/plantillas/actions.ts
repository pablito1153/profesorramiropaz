"use server";

import { revalidatePath } from "next/cache";
import { listarEjercicios } from "@/lib/rutina-admin";
import {
  agregarEjercicioPlantilla,
  crearPlantilla,
  editarEjercicioPlantilla,
  eliminarEjercicioPlantilla,
  eliminarPlantilla,
  listarPlantillas,
  renombrarPlantilla,
} from "@/lib/plantillas-admin";

export async function listarPlantillasAction() {
  return listarPlantillas();
}

export async function listarEjerciciosAction() {
  return listarEjercicios();
}

export type CrearPlantillaState = { ok: true } | { ok: false; error: string } | undefined;

export async function crearPlantillaAction(
  _state: CrearPlantillaState,
  formData: FormData,
): Promise<CrearPlantillaState> {
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const resultado = await crearPlantilla(nombre);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function renombrarPlantillaAction(id: string, nombre: string): Promise<AccionState> {
  const limpio = nombre.trim();
  if (!limpio) return { ok: false, error: "El nombre no puede estar vacío." };

  const resultado = await renombrarPlantilla(id, limpio);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function eliminarPlantillaAction(id: string): Promise<AccionState> {
  const resultado = await eliminarPlantilla(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function agregarEjercicioPlantillaAction(
  _state: AccionState,
  formData: FormData,
): Promise<AccionState> {
  const plantillaId = String(formData.get("plantillaId") ?? "");
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = Number(formData.get("repeticiones"));

  if (!plantillaId || !ejercicioId) return { ok: false, error: "Faltan datos." };
  if (!(series > 0) || !(repeticiones > 0)) {
    return { ok: false, error: "Series y repeticiones tienen que ser mayores a 0." };
  }

  const resultado = await agregarEjercicioPlantilla(plantillaId, ejercicioId, series, repeticiones);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function editarEjercicioPlantillaAction(
  id: string,
  series: number,
  repeticiones: number,
): Promise<AccionState> {
  if (!(series > 0) || !(repeticiones > 0)) {
    return { ok: false, error: "Series y repeticiones tienen que ser mayores a 0." };
  }

  const resultado = await editarEjercicioPlantilla(id, series, repeticiones);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function eliminarEjercicioPlantillaAction(id: string): Promise<AccionState> {
  const resultado = await eliminarEjercicioPlantilla(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}
