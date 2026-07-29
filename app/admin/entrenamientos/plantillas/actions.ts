"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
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
import { eliminarPlantillaDia, listarPlantillasDia, renombrarPlantillaDia } from "@/lib/plantillas-dia-admin";
import {
  parsearTipoMedida,
  repeticionesValidas,
  sanearRepeticiones,
  seriesCoincideConRepeticiones,
  type TipoMedida,
} from "@/lib/repeticiones";

export async function listarPlantillasAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillas();
}

export async function listarPlantillasDiaAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillasDia();
}

export async function listarEjerciciosAction() {
  if (!(await getAdminActual())) return [];
  return listarEjercicios();
}

export type CrearPlantillaState = { ok: true } | { ok: false; error: string } | undefined;

export async function crearPlantillaAction(
  _state: CrearPlantillaState,
  formData: FormData,
): Promise<CrearPlantillaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const resultado = await crearPlantilla(nombre);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function renombrarPlantillaAction(id: string, nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const limpio = nombre.trim();
  if (!limpio) return { ok: false, error: "El nombre no puede estar vacío." };

  const resultado = await renombrarPlantilla(id, limpio);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function eliminarPlantillaAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarPlantilla(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function renombrarPlantillaDiaAction(id: string, nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const limpio = nombre.trim();
  if (!limpio) return { ok: false, error: "El nombre no puede estar vacío." };

  const resultado = await renombrarPlantillaDia(id, limpio);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function eliminarPlantillaDiaAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarPlantillaDia(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function agregarEjercicioPlantillaAction(
  _state: AccionState,
  formData: FormData,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const plantillaId = String(formData.get("plantillaId") ?? "");
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = sanearRepeticiones(String(formData.get("repeticiones") ?? ""));
  const porLado = formData.get("porLado") === "1";
  const tipoMedida = parsearTipoMedida(formData.get("tipoMedida"));
  const sinPeso = formData.get("sinPeso") === "1";

  if (!plantillaId || !ejercicioId) return { ok: false, error: "Faltan datos." };
  if (!(series > 0) || !repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) {
    return { ok: false, error: "Revisá las series y las repeticiones." };
  }
  if (!tipoMedida) return { ok: false, error: "Tipo de medida inválido." };

  const resultado = await agregarEjercicioPlantilla(
    plantillaId,
    ejercicioId,
    series,
    repeticiones,
    porLado,
    tipoMedida,
    sinPeso,
  );
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function editarEjercicioPlantillaAction(
  id: string,
  series: number,
  repeticiones: string,
  porLado: boolean,
  tipoMedida: TipoMedida,
  sinPeso: boolean,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const repeticionesLimpias = sanearRepeticiones(repeticiones);
  if (!(series > 0) || !repeticionesValidas(repeticionesLimpias) || !seriesCoincideConRepeticiones(series, repeticionesLimpias)) {
    return { ok: false, error: "Revisá las series y las repeticiones." };
  }

  const resultado = await editarEjercicioPlantilla(id, series, repeticionesLimpias, porLado, tipoMedida, sinPeso);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}

export async function eliminarEjercicioPlantillaAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarEjercicioPlantilla(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true };
}
