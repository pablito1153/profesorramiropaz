import "server-only";
import { aColorNota, normalizarNotaFijado, type ColorNota } from "./nota-fijado";
import { supabaseAdmin } from "./supabase/admin";

/*
 * Alumnos que cada admin fija arriba de su lista del panel, en el orden que
 * elige arrastrando. Tabla `admin_alumnos_fijados` (migración
 * 20261002180000_crear_admin_alumnos_fijados.sql). Las funciones reciben el
 * admin explícito: lo que fija uno no le cambia la lista al otro.
 */

type Escritura = { ok: true } | { error: string };

const ERROR_GUARDAR = "No se pudo guardar el orden de los fijados.";

export type Fijado = { alumnoId: string; nota: string | null; color: ColorNota | null };

/** Los alumnos fijados por el admin con su nota y su color, en su orden. */
export async function listarFijados(adminId: string): Promise<Fijado[]> {
  if (!supabaseAdmin) return [];
  const { data, error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .select("alumno_id, nota, nota_color")
    .eq("admin_id", adminId)
    .order("posicion")
    .order("created_at");
  if (error) {
    console.error(`[alumnos-fijados:listar] ${error.message}`);
    return [];
  }
  return data.map((f) => ({
    alumnoId: f.alumno_id as string,
    nota: (f.nota as string | null) ?? null,
    color: aColorNota(f.nota_color),
  }));
}

/** Los ids de los alumnos fijados por el admin, en su orden. */
export async function listarIdsFijados(adminId: string): Promise<string[]> {
  return (await listarFijados(adminId)).map((f) => f.alumnoId);
}

/** Fija al alumno al final del bloque de fijados. Fijar a uno ya fijado no lo mueve. */
export async function fijarAlumno(adminId: string, alumnoId: string, nota?: string): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const notaNormalizada = normalizarNotaFijado(nota ?? "");
  if (!notaNormalizada.ok) return { error: notaNormalizada.error };
  const actuales = await listarIdsFijados(adminId);
  if (actuales.includes(alumnoId)) return { ok: true };

  const { error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .insert({ admin_id: adminId, alumno_id: alumnoId, posicion: actuales.length, nota: notaNormalizada.valor });
  if (error) {
    console.error(`[alumnos-fijados:fijar] ${error.message}`);
    return { error: "No se pudo fijar al alumno." };
  }
  return { ok: true };
}

/** Cambia la nota de un alumno ya fijado por el admin; vacío la borra. No fija de rebote. */
export async function guardarNotaFijado(adminId: string, alumnoId: string, nota: string): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const normalizada = normalizarNotaFijado(nota);
  if (!normalizada.ok) return { error: normalizada.error };
  const { data, error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .update({ nota: normalizada.valor })
    .eq("admin_id", adminId)
    .eq("alumno_id", alumnoId)
    .select("alumno_id");
  if (error) {
    console.error(`[alumnos-fijados:nota] ${error.message}`);
    return { error: "No se pudo guardar la nota." };
  }
  if (data.length === 0) return { error: "El alumno ya no está fijado." };
  return { ok: true };
}

/** Cambia el color de urgencia de un alumno ya fijado por el admin; null lo saca. No fija de rebote. */
export async function guardarColorFijado(adminId: string, alumnoId: string, color: ColorNota | null): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { data, error } = await supabaseAdmin
    .from("admin_alumnos_fijados")
    .update({ nota_color: aColorNota(color) })
    .eq("admin_id", adminId)
    .eq("alumno_id", alumnoId)
    .select("alumno_id");
  if (error) {
    console.error(`[alumnos-fijados:color] ${error.message}`);
    return { error: "No se pudo guardar el color." };
  }
  if (data.length === 0) return { error: "El alumno ya no está fijado." };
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
 * de rebote. El upsert manda sólo admin_id, alumno_id y posicion: así la nota (y
 * su color) de cada fila no se pisa (PostgREST actualiza únicamente las columnas del payload).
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
