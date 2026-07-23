"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import {
  guardarRutinaDia,
  listarAlumnos,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  obtenerRutinaAlumno,
  type BloqueBorradorPayload,
} from "@/lib/rutina-admin";
import { listarPlantillas } from "@/lib/plantillas-admin";
import type { BloquePlanificado } from "@/lib/rutinas";

export async function listarAlumnosAction() {
  if (!(await getAdminActual())) return [];
  return listarAlumnos();
}

export async function listarEjerciciosAction() {
  if (!(await getAdminActual())) return [];
  return listarEjercicios();
}

export async function listarEjerciciosRecientesAction() {
  if (!(await getAdminActual())) return [];
  return listarEjerciciosRecientes();
}

export async function listarEjerciciosMasUtilizadosAction() {
  if (!(await getAdminActual())) return [];
  return listarEjerciciosMasUtilizados();
}

export async function listarEjerciciosEntrenadosAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  if (!alumnoId) return [];
  return listarEjerciciosEntrenadosAlumno(alumnoId);
}

export async function obtenerRutinaAction(alumnoId: string) {
  if (!(await getAdminActual())) return {};
  return obtenerRutinaAlumno(alumnoId);
}

export async function listarPlantillasAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillas();
}

export type GuardarRutinaDiaState =
  | { ok: true; bloques: BloquePlanificado[] }
  | { ok: false; error: string }
  | undefined;

/** Valida la forma del borrador que llega serializado del constructor. */
function parsearBorrador(crudo: string): BloqueBorradorPayload[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  if (!Array.isArray(datos)) return null;

  const bloques: BloqueBorradorPayload[] = [];
  for (const bloque of datos) {
    if (typeof bloque !== "object" || bloque === null) return null;
    const b = bloque as Record<string, unknown>;
    if (b.id !== null && typeof b.id !== "string") return null;
    if (typeof b.nombre !== "string") return null;
    if (!Array.isArray(b.ejercicios)) return null;

    const ejercicios: BloqueBorradorPayload["ejercicios"] = [];
    for (const ejercicio of b.ejercicios) {
      if (typeof ejercicio !== "object" || ejercicio === null) return null;
      const e = ejercicio as Record<string, unknown>;
      if (e.id !== null && typeof e.id !== "string") return null;
      if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
      const series = Number(e.series);
      const repeticiones = Number(e.repeticiones);
      if (!Number.isInteger(series) || series <= 0) return null;
      if (!Number.isInteger(repeticiones) || repeticiones <= 0) return null;
      if (e.observaciones !== null && typeof e.observaciones !== "string") return null;

      ejercicios.push({
        id: (e.id as string | null) ?? null,
        ejercicioId: e.ejercicioId,
        series,
        repeticiones,
        observaciones: (e.observaciones as string | null) ?? null,
      });
    }

    bloques.push({ id: (b.id as string | null) ?? null, nombre: b.nombre, ejercicios });
  }
  return bloques;
}

/**
 * Única mutación del constructor de rutinas: recibe el borrador completo del
 * día y lo guarda de una. Todas las ediciones (agregar, mover, agrupar,
 * borrar, cambiar series/repeticiones) viajan juntas en esta sola petición.
 */
export async function guardarRutinaDiaAction(
  _state: GuardarRutinaDiaState,
  formData: FormData,
): Promise<GuardarRutinaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const fecha = String(formData.get("fecha") ?? "");
  const crudo = String(formData.get("borrador") ?? "");

  if (!alumnoId || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return { ok: false, error: "Faltan datos." };
  }

  const bloques = parsearBorrador(crudo);
  if (!bloques) return { ok: false, error: "El borrador llegó incompleto o mal formado." };

  const resultado = await guardarRutinaDia(alumnoId, fecha, bloques);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);

  return { ok: true, bloques: resultado.bloques };
}
