"use server";

import { revalidatePath } from "next/cache";
import { leerActividadFijaFormulario, leerActividadFormulario } from "@/lib/actividades-extra";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { createClient } from "@/lib/supabase/server";

export type ResultadoActividad = { ok: true } | { ok: false; error: string };

const SIN_PERMISO = "Tu cuenta no puede registrar actividades en este momento.";
const FALLO = "No se pudo guardar. Probá de nuevo.";

/**
 * El cliente de la sesión del alumno y su id, sólo si tiene fila en `alumnos`
 * y está activo (un admin logueado no cuenta). Las escrituras van con este
 * cliente, no con la service role: así la RLS de `actividades_extra` también
 * verifica que la actividad sea suya, aunque alguien llame la acción a mano.
 */
async function alumnoActivoDeLaSesion() {
  const supabase = await createClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("alumnos").select("id, activo").eq("id", user.id).maybeSingle();
  return data?.activo ? { supabase, alumnoId: user.id } : null;
}

function revalidar(alumnoId: string) {
  revalidatePath("/entrenamientos/historial");
  revalidatePath("/entrenamientos");
  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
}

/** Crea una actividad, o la edita si el formulario trae `id`. */
export async function guardarActividadAction(formData: FormData): Promise<ResultadoActividad> {
  const sesion = await alumnoActivoDeLaSesion();
  if (!sesion) return { ok: false, error: SIN_PERMISO };
  const { supabase, alumnoId } = sesion;

  const lectura = leerActividadFormulario(formData, fechaISO(hoyArgentina()));
  if (!lectura.ok) return lectura;
  const { datos } = lectura;
  const campos = {
    fecha: datos.fecha,
    tipo: datos.tipo,
    nombre: datos.nombre,
    duracion_minutos: datos.duracionMinutos,
    intensidad: datos.intensidad,
    notas: datos.notas,
  };

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    const { error } = await supabase.from("actividades_extra").insert({ alumno_id: alumnoId, ...campos });
    if (error) {
      console.error("[actividades] crear:", error.message);
      return { ok: false, error: FALLO };
    }
  } else {
    // Filtrar también por alumno y exigir una fila afectada: con un id ajeno o
    // ya borrado, la RLS no deja tocar nada y hay que avisarlo.
    const { data, error } = await supabase
      .from("actividades_extra")
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("alumno_id", alumnoId)
      .select("id");
    if (error) {
      console.error("[actividades] editar:", error.message);
      return { ok: false, error: FALLO };
    }
    if (!data || data.length === 0) return { ok: false, error: "No encontramos esa actividad." };
  }

  revalidar(alumnoId);
  return { ok: true };
}

export async function borrarActividadAction(id: string): Promise<ResultadoActividad> {
  const sesion = await alumnoActivoDeLaSesion();
  if (!sesion) return { ok: false, error: SIN_PERMISO };
  const { supabase, alumnoId } = sesion;
  if (typeof id !== "string" || !id) return { ok: false, error: "No encontramos esa actividad." };

  const { data, error } = await supabase
    .from("actividades_extra")
    .delete()
    .eq("id", id)
    .eq("alumno_id", alumnoId)
    .select("id");
  if (error) {
    console.error("[actividades] borrar:", error.message);
    return { ok: false, error: "No se pudo borrar. Probá de nuevo." };
  }
  if (!data || data.length === 0) return { ok: false, error: "No encontramos esa actividad." };

  revalidar(alumnoId);
  return { ok: true };
}

/**
 * Crea una actividad fija, o la edita si el formulario trae `id`. No anota
 * nada acá: lo hace la lectura de Historial que dispara `revalidatePath`
 * (ver `listarActividadesAlumno`). Editar vale desde mañana; lo ya anotado,
 * incluido hoy, queda como estaba.
 */
export async function guardarActividadFijaAction(formData: FormData): Promise<ResultadoActividad> {
  const sesion = await alumnoActivoDeLaSesion();
  if (!sesion) return { ok: false, error: SIN_PERMISO };
  const { supabase, alumnoId } = sesion;

  const lectura = leerActividadFijaFormulario(formData);
  if (!lectura.ok) return lectura;
  const { datos } = lectura;
  const campos = {
    tipo: datos.tipo,
    nombre: datos.nombre,
    dias_semana: datos.diasSemana,
    duracion_minutos: datos.duracionMinutos,
    intensidad: datos.intensidad,
  };

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    const { error } = await supabase.from("actividades_fijas").insert({ alumno_id: alumnoId, ...campos });
    if (error) {
      console.error("[actividades] crear fija:", error.message);
      return { ok: false, error: FALLO };
    }
  } else {
    const { data, error } = await supabase
      .from("actividades_fijas")
      .update({ ...campos, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("alumno_id", alumnoId)
      .select("id");
    if (error) {
      console.error("[actividades] editar fija:", error.message);
      return { ok: false, error: FALLO };
    }
    if (!data || data.length === 0) return { ok: false, error: "No encontramos esa actividad fija." };
  }

  revalidar(alumnoId);
  return { ok: true };
}

/** "Dejar de repetir": borra la fija. Los días ya anotados quedan en el historial. */
export async function borrarActividadFijaAction(id: string): Promise<ResultadoActividad> {
  const sesion = await alumnoActivoDeLaSesion();
  if (!sesion) return { ok: false, error: SIN_PERMISO };
  const { supabase, alumnoId } = sesion;
  if (typeof id !== "string" || !id) return { ok: false, error: "No encontramos esa actividad fija." };

  const { data, error } = await supabase
    .from("actividades_fijas")
    .delete()
    .eq("id", id)
    .eq("alumno_id", alumnoId)
    .select("id");
  if (error) {
    console.error("[actividades] borrar fija:", error.message);
    return { ok: false, error: "No se pudo borrar. Probá de nuevo." };
  }
  if (!data || data.length === 0) return { ok: false, error: "No encontramos esa actividad fija." };

  revalidar(alumnoId);
  return { ok: true };
}
