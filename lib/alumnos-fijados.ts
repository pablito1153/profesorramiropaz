import "server-only";
import { supabaseAdmin } from "./supabase/admin";

/*
 * Alumnos que cada admin fija arriba de su lista del panel, en el orden que
 * elige arrastrando. Tabla `admin_alumnos_fijados` (migración
 * 20261002180000_crear_admin_alumnos_fijados.sql). Las funciones reciben el
 * admin explícito: lo que fija uno no le cambia la lista al otro.
 */

type Escritura = { ok: true } | { error: string };

const ERROR_GUARDAR = "No se pudo guardar el orden de los fijados.";

/** Los ids de los alumnos fijados por el admin, en su orden. */
export async function listarIdsFijados(adminId: string): Promise<string[]> {
  if (!supabaseAdmin) return [];
  const { data, error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .select("alumno_id")
    .eq("admin_id", adminId)
    .order("posicion")
    .order("created_at");
  if (error) {
    console.error(`[alumnos-fijados:listar] ${error.message}`);
    return [];
  }
  return data.map((f) => f.alumno_id as string);
}

/** Fija al alumno al final del bloque de fijados. Fijar a uno ya fijado no lo mueve. */
export async function fijarAlumno(adminId: string, alumnoId: string): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const actuales = await listarIdsFijados(adminId);
  if (actuales.includes(alumnoId)) return { ok: true };

  const { error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .insert({ admin_id: adminId, alumno_id: alumnoId, posicion: actuales.length });
  if (error) {
    console.error(`[alumnos-fijados:fijar] ${error.message}`);
    return { error: "No se pudo fijar al alumno." };
  }
  return { ok: true };
}

export async function desfijarAlumno(adminId: string, alumnoId: string): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .delete()
    .eq("admin_id", adminId)
    .eq("alumno_id", alumnoId);
  if (error) {
    console.error(`[alumnos-fijados:desfijar] ${error.message}`);
    return { error: "No se pudo desfijar al alumno." };
  }
  return { ok: true };
}

/**
 * Guarda el orden nuevo reescribiendo la posición de cada fijado. Sólo toca
 * filas que ya existen: un id que no estaba fijado se ignora en vez de fijarse
 * de rebote.
 */
export async function reordenarFijados(adminId: string, idsEnOrden: string[]): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const actuales = new Set(await listarIdsFijados(adminId));
  const filas = idsEnOrden
    .filter((id, i) => actuales.has(id) && idsEnOrden.indexOf(id) === i)
    .map((alumnoId, posicion) => ({ admin_id: adminId, alumno_id: alumnoId, posicion }));
  if (filas.length === 0) return { ok: true };

  const { error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .upsert(filas, { onConflict: "admin_id,alumno_id" });
  if (error) {
    console.error(`[alumnos-fijados:reordenar] ${error.message}`);
    return { error: ERROR_GUARDAR };
  }
  return { ok: true };
}
