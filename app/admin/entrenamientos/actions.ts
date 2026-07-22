"use server";

import { getAdminActual } from "@/lib/admin-auth";
import {
  listarAlumnos,
  listarEjercicios,
  listarEjerciciosEntrenadosAlumno,
  listarEjerciciosMasUtilizados,
  listarEjerciciosRecientes,
  obtenerRutinaAlumno,
} from "@/lib/rutina-admin";
import { aplicarPlantilla, listarPlantillas } from "@/lib/plantillas-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";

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

export type AplicarPlantillaState = { ok: true } | { ok: false; error: string } | undefined;

export async function aplicarPlantillaAction(
  _state: AplicarPlantillaState,
  formData: FormData,
): Promise<AplicarPlantillaState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const fecha = String(formData.get("fecha") ?? "");
  const plantillaId = String(formData.get("plantillaId") ?? "");

  if (!alumnoId || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !plantillaId) {
    return { ok: false, error: "Faltan datos." };
  }

  const resultado = await aplicarPlantilla(plantillaId, alumnoId, fecha);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  return { ok: true };
}

export type CrearBloqueState = { ok: true } | { ok: false; error: string } | undefined;

export async function crearBloqueAction(
  _state: CrearBloqueState,
  formData: FormData,
): Promise<CrearBloqueState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const fecha = String(formData.get("fecha") ?? "");
  const nombre = String(formData.get("nombre") ?? "").trim();

  if (!alumnoId || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !nombre) {
    return { ok: false, error: "Faltan datos." };
  }
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };

  const { data: existentes } = await supabaseAdmin
    .from("rutina_bloques")
    .select("orden")
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin
    .from("rutina_bloques")
    .insert({ alumno_id: alumnoId, fecha, nombre, orden: siguienteOrden });

  if (error) return { ok: false, error: "No se pudo crear el bloque." };

  return { ok: true };
}

export type EliminarBloqueState = { ok: true } | { ok: false; error: string } | undefined;

export async function eliminarBloqueAction(
  _state: EliminarBloqueState,
  formData: FormData,
): Promise<EliminarBloqueState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const bloqueId = String(formData.get("bloqueId") ?? "");
  if (!bloqueId) return { ok: false, error: "Falta el bloque." };
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("rutina_bloques").delete().eq("id", bloqueId);
  if (error) return { ok: false, error: "No se pudo eliminar el bloque." };

  return { ok: true };
}

export type MoverBloqueState = { ok: true } | { ok: false; error: string } | undefined;

export async function moverBloqueAction(
  _state: MoverBloqueState,
  formData: FormData,
): Promise<MoverBloqueState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const bloqueId = String(formData.get("bloqueId") ?? "");
  const direccion = String(formData.get("direccion") ?? "");
  if (!bloqueId || (direccion !== "arriba" && direccion !== "abajo")) {
    return { ok: false, error: "Faltan datos." };
  }
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };

  const { data: bloque } = await supabaseAdmin
    .from("rutina_bloques")
    .select("id, alumno_id, fecha, orden")
    .eq("id", bloqueId)
    .single();
  if (!bloque) return { ok: false, error: "No se encontró el bloque." };

  const { data: hermanos } = await supabaseAdmin
    .from("rutina_bloques")
    .select("id, orden")
    .eq("alumno_id", bloque.alumno_id)
    .eq("fecha", bloque.fecha)
    .order("orden", { ascending: true });

  const lista = hermanos ?? [];
  const indice = lista.findIndex((b) => b.id === bloqueId);
  const indiceVecino = direccion === "arriba" ? indice - 1 : indice + 1;
  if (indice === -1 || indiceVecino < 0 || indiceVecino >= lista.length) {
    return { ok: true }; // ya está en la punta, no hay nada para mover
  }

  const vecino = lista[indiceVecino];
  const actual = lista[indice];

  const [{ error: error1 }, { error: error2 }] = await Promise.all([
    supabaseAdmin.from("rutina_bloques").update({ orden: vecino.orden }).eq("id", actual.id),
    supabaseAdmin.from("rutina_bloques").update({ orden: actual.orden }).eq("id", vecino.id),
  ]);

  if (error1 || error2) return { ok: false, error: "No se pudo reordenar." };

  return { ok: true };
}

export type AgregarEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function agregarEjercicioAction(
  _state: AgregarEjercicioState,
  formData: FormData,
): Promise<AgregarEjercicioState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const bloqueId = String(formData.get("bloqueId") ?? "");
  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = Number(formData.get("repeticiones"));
  const observaciones = String(formData.get("observaciones") ?? "").trim() || null;

  if (!bloqueId || !ejercicioId) {
    return { ok: false, error: "Faltan datos." };
  }
  if (!(series > 0) || !(repeticiones > 0)) {
    return { ok: false, error: "Series y repeticiones tienen que ser mayores a 0." };
  }
  if (!supabaseAdmin) {
    return { ok: false, error: "Falta configurar Supabase." };
  }

  const { data: bloque } = await supabaseAdmin
    .from("rutina_bloques")
    .select("id, alumno_id, fecha")
    .eq("id", bloqueId)
    .single();
  if (!bloque) return { ok: false, error: "No se encontró el bloque." };

  const { data: existentes } = await supabaseAdmin
    .from("rutina_ejercicios")
    .select("orden")
    .eq("bloque_id", bloqueId)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin.from("rutina_ejercicios").insert({
    alumno_id: bloque.alumno_id,
    fecha: bloque.fecha,
    bloque_id: bloque.id,
    ejercicio_id: ejercicioId,
    series,
    repeticiones,
    observaciones,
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
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const rutinaEjercicioId = String(formData.get("rutinaEjercicioId") ?? "");
  const series = Number(formData.get("series"));
  const repeticiones = Number(formData.get("repeticiones"));
  const observaciones = String(formData.get("observaciones") ?? "").trim() || null;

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
    .update({ series, repeticiones, observaciones })
    .eq("id", rutinaEjercicioId);

  if (error) return { ok: false, error: "No se pudo actualizar." };

  return { ok: true };
}

export type EliminarEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function eliminarEjercicioAction(
  _state: EliminarEjercicioState,
  formData: FormData,
): Promise<EliminarEjercicioState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const rutinaEjercicioId = String(formData.get("rutinaEjercicioId") ?? "");
  if (!rutinaEjercicioId) return { ok: false, error: "Falta el ejercicio." };
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("rutina_ejercicios").delete().eq("id", rutinaEjercicioId);
  if (error) return { ok: false, error: "No se pudo eliminar." };

  return { ok: true };
}
