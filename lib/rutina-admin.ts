import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { EjercicioPlanificado } from "./rutinas";

export type AlumnoResumen = { id: string; nombre: string; email: string };
export type Ejercicio = { id: string; nombre: string };

export async function listarAlumnos(): Promise<AlumnoResumen[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.from("alumnos").select("id, nombre, email").order("nombre");
  return data ?? [];
}

export async function listarEjercicios(): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.from("ejercicios").select("id, nombre").order("nombre");
  return data ?? [];
}

/** Plan de un alumno agrupado por fecha puntual ("YYYY-MM-DD"). */
export async function obtenerRutinaAlumno(
  alumnoId: string,
): Promise<Record<string, EjercicioPlanificado[]>> {
  if (!supabaseAdmin) return {};

  const { data } = await supabaseAdmin
    .from("rutina_ejercicios")
    .select("id, fecha, series, repeticiones, orden, ejercicio_id, ejercicios(nombre)")
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: true })
    .order("orden", { ascending: true });

  const porFecha: Record<string, EjercicioPlanificado[]> = {};
  for (const row of data ?? []) {
    const r = row as {
      id: string;
      fecha: string;
      series: number;
      repeticiones: number;
      orden: number;
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
    };
    const ejercicio = Array.isArray(r.ejercicios) ? r.ejercicios[0] : r.ejercicios;
    (porFecha[r.fecha] ??= []).push({
      id: r.id,
      ejercicioId: r.ejercicio_id,
      nombre: ejercicio?.nombre ?? "Ejercicio",
      series: r.series,
      repeticiones: r.repeticiones,
      orden: r.orden,
      media: [], // el calendario de admin no necesita mostrar fotos/videos acá
    });
  }
  return porFecha;
}
