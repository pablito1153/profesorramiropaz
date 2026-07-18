"use server";

import { crearAlumno } from "@/lib/alumnos";
import { enviarCredencialesAlumno } from "@/lib/resend";
import { listarAlumnos, listarEjercicios, obtenerRutinaAlumno } from "@/lib/rutina-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type CrearAlumnoState =
  | { ok: true; nombre: string; email: string; password: string }
  | { ok: false; error: string }
  | undefined;

export async function crearAlumnoAction(
  _state: CrearAlumnoState,
  formData: FormData,
): Promise<CrearAlumnoState> {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!nombre || !email) {
    return { ok: false, error: "Completá nombre y email." };
  }

  try {
    const { password } = await crearAlumno(nombre, email);
    // Best-effort: si Resend no está configurado o falla, el admin igual
    // tiene la contraseña en pantalla para pasarla a mano.
    enviarCredencialesAlumno({ nombre, email, password }).catch(() => {});
    return { ok: true, nombre, email, password };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el alumno.",
    };
  }
}

export async function listarAlumnosAction() {
  return listarAlumnos();
}

export async function listarEjerciciosAction() {
  return listarEjercicios();
}

export async function obtenerRutinaAction(alumnoId: string) {
  return obtenerRutinaAlumno(alumnoId);
}

export type AgregarEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function agregarEjercicioAction(
  _state: AgregarEjercicioState,
  formData: FormData,
): Promise<AgregarEjercicioState> {
  const alumnoId = String(formData.get("alumnoId") ?? "");
  const fecha = String(formData.get("fecha") ?? "");
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = Number(formData.get("repeticiones"));

  if (!alumnoId || !ejercicioId || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return { ok: false, error: "Faltan datos." };
  }
  if (!(series > 0) || !(repeticiones > 0)) {
    return { ok: false, error: "Series y repeticiones tienen que ser mayores a 0." };
  }
  if (!supabaseAdmin) {
    return { ok: false, error: "Falta configurar Supabase." };
  }

  const { data: existentes } = await supabaseAdmin
    .from("rutina_ejercicios")
    .select("orden")
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin.from("rutina_ejercicios").insert({
    alumno_id: alumnoId,
    fecha,
    ejercicio_id: ejercicioId,
    series,
    repeticiones,
    orden: siguienteOrden,
  });

  if (error) return { ok: false, error: "No se pudo agregar el ejercicio." };

  return { ok: true };
}

export type EditarEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function editarEjercicioAction(
  _state: EditarEjercicioState,
  formData: FormData,
): Promise<EditarEjercicioState> {
  const rutinaEjercicioId = String(formData.get("rutinaEjercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = Number(formData.get("repeticiones"));

  if (!rutinaEjercicioId) {
    return { ok: false, error: "Falta el ejercicio." };
  }
  if (!(series > 0) || !(repeticiones > 0)) {
    return { ok: false, error: "Series y repeticiones tienen que ser mayores a 0." };
  }
  if (!supabaseAdmin) {
    return { ok: false, error: "Falta configurar Supabase." };
  }

  const { error } = await supabaseAdmin
    .from("rutina_ejercicios")
    .update({ series, repeticiones })
    .eq("id", rutinaEjercicioId);

  if (error) return { ok: false, error: "No se pudo actualizar." };

  return { ok: true };
}

export type EliminarEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function eliminarEjercicioAction(
  _state: EliminarEjercicioState,
  formData: FormData,
): Promise<EliminarEjercicioState> {
  const rutinaEjercicioId = String(formData.get("rutinaEjercicioId") ?? "");
  if (!rutinaEjercicioId) return { ok: false, error: "Falta el ejercicio." };
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("rutina_ejercicios").delete().eq("id", rutinaEjercicioId);
  if (error) return { ok: false, error: "No se pudo eliminar." };

  return { ok: true };
}
