"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import {
  crearDia,
  crearSemana,
  duplicarRutinaDia,
  eliminarDia,
  eliminarSemana,
  guardarRutinaDia,
  listarAlumnos,
  listarDiasAlumno,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  listarSemanasAlumno,
  obtenerRutinaAlumno,
  reabrirDia,
  renombrarDia,
  type BloqueBorradorPayload,
} from "@/lib/rutina-admin";
import { crearPlantillaDesdeEjercicios, listarPlantillas, obtenerPlantillaPorId, type Plantilla } from "@/lib/plantillas-admin";
import {
  crearPlantillaDiaDesdeBloques,
  listarPlantillasDia,
  obtenerPlantillaDiaPorId,
  type PlantillaDia,
} from "@/lib/plantillas-dia-admin";
import type { BloquePlanificado } from "@/lib/rutinas";
import {
  parsearTipoMedida,
  repeticionesValidas,
  sanearRepeticiones,
  seriesCoincideConRepeticiones,
  type TipoMedida,
} from "@/lib/repeticiones";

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

export async function listarPlantillasDiaAction() {
  if (!(await getAdminActual())) return [];
  return listarPlantillasDia();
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
      const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
      if (!Number.isInteger(series) || series <= 0) return null;
      if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
      if (e.observaciones !== null && typeof e.observaciones !== "string") return null;
      const tipoMedida = parsearTipoMedida(e.tipoMedida);
      if (!tipoMedida) return null;
      if (typeof e.porLado !== "boolean") return null;
      if (typeof e.sinPeso !== "boolean") return null;
      if (typeof e.agrupadoConAnterior !== "boolean") return null;

      ejercicios.push({
        id: (e.id as string | null) ?? null,
        ejercicioId: e.ejercicioId,
        series,
        repeticiones,
        observaciones: (e.observaciones as string | null) ?? null,
        porLado: e.porLado,
        tipoMedida,
        sinPeso: e.sinPeso,
        agrupadoConAnterior: e.agrupadoConAnterior,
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
  const diaId = String(formData.get("diaId") ?? "");
  const crudo = String(formData.get("borrador") ?? "");

  if (!alumnoId || !diaId) {
    return { ok: false, error: "Faltan datos." };
  }

  const bloques = parsearBorrador(crudo);
  if (!bloques) return { ok: false, error: "El borrador llegó incompleto o mal formado." };

  const resultado = await guardarRutinaDia(alumnoId, diaId, bloques);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);

  return { ok: true, bloques: resultado.bloques };
}

export type DuplicarRutinaDiaState = { ok: true } | { ok: false; error: string } | undefined;

/**
 * Copia la rutina ya guardada de un día a otras semanas del mismo alumno,
 * creando un día nuevo en cada una (ver duplicarRutinaDia en
 * lib/rutina-admin.ts). El día de origen siempre se lee de la base, nunca
 * del borrador sin guardar del cliente.
 */
export async function duplicarRutinaDiaAction(
  alumnoId: string,
  diaIdOrigen: string,
  numerosSemanaDestino: number[],
): Promise<DuplicarRutinaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !diaIdOrigen) return { ok: false, error: "Faltan datos." };
  if (numerosSemanaDestino.some((n) => !Number.isInteger(n) || n < 1)) {
    return { ok: false, error: "Semana inválida." };
  }

  const resultado = await duplicarRutinaDia(alumnoId, diaIdOrigen, numerosSemanaDestino);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);

  return { ok: true };
}

export async function listarDiasAlumnoAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  return listarDiasAlumno(alumnoId);
}

export async function listarSemanasAlumnoAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  return listarSemanasAlumno(alumnoId);
}

export type CrearSemanaState = { ok: true; numeroSemana: number } | { ok: false; error: string } | undefined;

export async function crearSemanaAction(alumnoId: string): Promise<CrearSemanaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId) return { ok: false, error: "Falta el alumno." };

  const resultado = await crearSemana(alumnoId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, numeroSemana: resultado.numeroSemana };
}

export async function eliminarSemanaAction(alumnoId: string, numeroSemana: number): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarSemana(alumnoId, numeroSemana);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export type CrearDiaState = { ok: true; id: string } | { ok: false; error: string } | undefined;

export async function crearDiaAction(
  alumnoId: string,
  numeroSemana: number,
  numeroDia: number | null,
): Promise<CrearDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !Number.isInteger(numeroSemana) || numeroSemana < 1) {
    return { ok: false, error: "Datos inválidos." };
  }

  const resultado = await crearDia(alumnoId, numeroSemana, numeroDia, null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true, id: resultado.id };
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function renombrarDiaAction(alumnoId: string, diaId: string, nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await renombrarDia(alumnoId, diaId, nombre.trim() || null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export async function reabrirDiaAction(alumnoId: string, diaId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await reabrirDia(alumnoId, diaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

export async function eliminarDiaAction(alumnoId: string, diaId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarDia(alumnoId, diaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  return { ok: true };
}

/** Valida la lista de ejercicios de un bloque que se quiere guardar como plantilla. */
type EjercicioPlantillaParseado = {
  ejercicioId: string;
  series: number;
  repeticiones: string;
  porLado: boolean;
  tipoMedida: TipoMedida;
  sinPeso: boolean;
  agrupadoConAnterior: boolean;
};

function parsearEjerciciosPlantilla(crudo: string): EjercicioPlantillaParseado[] | null {
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return null;
  }
  if (!Array.isArray(datos)) return null;

  const ejercicios: EjercicioPlantillaParseado[] = [];
  for (const item of datos) {
    if (typeof item !== "object" || item === null) return null;
    const e = item as Record<string, unknown>;
    if (typeof e.ejercicioId !== "string" || !e.ejercicioId) return null;
    const series = Number(e.series);
    const repeticiones = sanearRepeticiones(String(e.repeticiones ?? ""));
    if (!Number.isInteger(series) || series <= 0) return null;
    if (!repeticionesValidas(repeticiones) || !seriesCoincideConRepeticiones(series, repeticiones)) return null;
    const tipoMedida = parsearTipoMedida(e.tipoMedida);
    if (!tipoMedida) return null;
    if (typeof e.porLado !== "boolean") return null;
    if (typeof e.sinPeso !== "boolean") return null;
    if (typeof e.agrupadoConAnterior !== "boolean") return null;
    ejercicios.push({
      ejercicioId: e.ejercicioId,
      series,
      repeticiones,
      porLado: e.porLado,
      tipoMedida,
      sinPeso: e.sinPeso,
      agrupadoConAnterior: e.agrupadoConAnterior,
    });
  }
  return ejercicios;
}

export type CrearPlantillaDesdeBloqueState =
  | { ok: true; plantilla: Plantilla }
  | { ok: false; error: string }
  | undefined;

/**
 * Guarda un bloque del constructor como plantilla nueva y reutilizable.
 * Cierra el otro sentido del flujo: "aplicarPlantilla" ya vuelca una
 * plantilla en el borrador, esto hace el camino inverso.
 */
export async function crearPlantillaDesdeBloqueAction(
  _state: CrearPlantillaDesdeBloqueState,
  formData: FormData,
): Promise<CrearPlantillaDesdeBloqueState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const crudo = String(formData.get("ejercicios") ?? "");

  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const ejercicios = parsearEjerciciosPlantilla(crudo);
  if (!ejercicios) return { ok: false, error: "El bloque llegó incompleto o mal formado." };

  const resultado = await crearPlantillaDesdeEjercicios(nombre, ejercicios);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  const plantilla = await obtenerPlantillaPorId(resultado.id);
  if (!plantilla) return { ok: false, error: "La plantilla se creó pero no se pudo volver a leer." };

  revalidatePath("/admin/entrenamientos/plantillas");

  return { ok: true, plantilla };
}

export type CrearPlantillaDiaState =
  | { ok: true; plantilla: PlantillaDia }
  | { ok: false; error: string }
  | undefined;

/**
 * Guarda el día completo del constructor (todos sus bloques, con nombre y
 * ejercicios) como plantilla de día reutilizable. Reusa el mismo parser que
 * el guardado normal del día (`parsearBorrador`): la forma que viaja es
 * idéntica, acá sólo se ignoran `id` y `observaciones` porque una plantilla
 * no referencia filas concretas de `rutina_ejercicios` ni notas puntuales.
 */
export async function crearPlantillaDiaDesdeDiaAction(
  _state: CrearPlantillaDiaState,
  formData: FormData,
): Promise<CrearPlantillaDiaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const crudo = String(formData.get("borrador") ?? "");

  if (!nombre) return { ok: false, error: "Ponele un nombre a la plantilla." };

  const bloques = parsearBorrador(crudo);
  if (!bloques) return { ok: false, error: "El día llegó incompleto o mal formado." };

  const resultado = await crearPlantillaDiaDesdeBloques(
    nombre,
    bloques.map((b) => ({
      nombre: b.nombre,
      ejercicios: b.ejercicios.map((e) => ({
        ejercicioId: e.ejercicioId,
        series: e.series,
        repeticiones: e.repeticiones,
        porLado: e.porLado,
        tipoMedida: e.tipoMedida,
        sinPeso: e.sinPeso,
        agrupadoConAnterior: e.agrupadoConAnterior,
      })),
    })),
  );
  if ("error" in resultado) return { ok: false, error: resultado.error };

  const plantilla = await obtenerPlantillaDiaPorId(resultado.id);
  if (!plantilla) return { ok: false, error: "La plantilla se creó pero no se pudo volver a leer." };

  revalidatePath("/admin/entrenamientos/plantillas");

  return { ok: true, plantilla };
}
