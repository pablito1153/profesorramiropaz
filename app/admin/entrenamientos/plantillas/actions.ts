"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import {
  crearPlantillaDesdeEjercicios,
  eliminarPlantilla,
  listarPlantillas,
  reemplazarPlantilla,
  renombrarPlantilla,
} from "@/lib/plantillas-admin";
import {
  crearPlantillaDiaDesdeBloques,
  eliminarPlantillaDia,
  listarPlantillasDia,
  reemplazarPlantillaDia,
  renombrarPlantillaDia,
} from "@/lib/plantillas-dia-admin";
import { bloquesParaPlantilla, parsearBorrador } from "@/lib/borrador";
import { CONFIG_NORMAL, validarModalidad } from "@/lib/bloques-cronometrados";

export async function listarPlantillasAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillas();
}

export async function listarPlantillasDiaAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillasDia();
}

export type GuardarPlantillaState =
  | { ok: true; id: string }
  | { ok: false; error: string }
  | undefined;

/**
 * Guardado único del editor de plantillas, para los cuatro casos: crear o
 * pisar, de bloque o de día. El borrador llega con la misma forma serializada
 * que el del día de un alumno, así que lo valida el mismo `parsearBorrador`.
 *
 * Sin `plantillaId` crea una plantilla nueva. Eso es lo que hace que "crear
 * desde otra plantilla" no pueda tocar la original: el editor se abre con una
 * copia y sin id, así que al guardar no hay a qué apuntar.
 */
export async function guardarPlantillaAction(
  _state: GuardarPlantillaState,
  formData: FormData,
): Promise<GuardarPlantillaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const tipo = String(formData.get("tipo") ?? "");
  const plantillaId = String(formData.get("plantillaId") ?? "").trim();
  const nombre = String(formData.get("nombre") ?? "").trim();
  const crudo = String(formData.get("borrador") ?? "");

  if (tipo !== "bloque" && tipo !== "dia") return { ok: false, error: "Tipo de plantilla inválido." };
  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const bloques = parsearBorrador(crudo);
  if (!bloques) return { ok: false, error: "La plantilla llegó incompleta o mal formada." };

  const paraGuardar = bloquesParaPlantilla(bloques);

  // Mismas reglas de AMRAP/EMOM que el guardado de un día: mejor avisarlo acá
  // que rebotar contra el check de la base con un error genérico.
  for (const bloque of paraGuardar) {
    const error = validarModalidad(bloque, bloque.ejercicios);
    if (error) return { ok: false, error };
  }

  if (tipo === "dia") {
    const resultado = plantillaId
      ? await reemplazarPlantillaDia(plantillaId, nombre, paraGuardar)
      : await crearPlantillaDiaDesdeBloques(nombre, paraGuardar);
    if ("error" in resultado) return { ok: false, error: resultado.error };

    revalidatePath("/admin/entrenamientos/plantillas");
    return { ok: true, id: "id" in resultado ? resultado.id : plantillaId };
  }

  // Una plantilla de bloque es un solo grupo de ejercicios: el editor lo
  // garantiza con `maxBloques={1}`, pero el chequeo va igual porque el payload
  // llega del cliente.
  const conEjercicios = paraGuardar.filter((b) => b.ejercicios.length > 0);
  if (conEjercicios.length > 1) {
    return { ok: false, error: "Una plantilla de bloque es un solo grupo de ejercicios." };
  }
  const ejercicios = conEjercicios[0]?.ejercicios ?? [];
  const config = conEjercicios[0] ?? CONFIG_NORMAL;
  const modalidad = { modalidad: config.modalidad, duracionSegundos: config.duracionSegundos, vueltas: config.vueltas };

  const resultado = plantillaId
    ? await reemplazarPlantilla(plantillaId, nombre, ejercicios, modalidad)
    : await crearPlantillaDesdeEjercicios(nombre, ejercicios, modalidad);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/plantillas");
  return { ok: true, id: "id" in resultado ? resultado.id : plantillaId };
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
