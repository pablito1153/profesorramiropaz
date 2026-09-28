import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";
import { etiquetaSesion, type ActividadExtra } from "./actividades-extra";
import { fechaISODesdeTimestamp } from "./fecha";

/**
 * Lecturas de actividades extra y de las rutinas completadas que se muestran
 * al lado. El alumno lee con el cliente de su sesión (la RLS decide qué ve);
 * el panel del profe lee con la service role, después de verificar que es
 * admin, como el resto de la ficha del alumno.
 */

type FilaActividad = {
  id: string;
  fecha: string;
  tipo: string;
  nombre: string | null;
  duracion_minutos: number;
  intensidad: number;
  notas: string | null;
};

const COLUMNAS = "id, fecha, tipo, nombre, duracion_minutos, intensidad, notas";

function aActividad(fila: FilaActividad): ActividadExtra {
  return {
    id: fila.id,
    fecha: fila.fecha,
    tipo: fila.tipo,
    nombre: fila.nombre,
    duracionMinutos: fila.duracion_minutos,
    intensidad: fila.intensidad,
    notas: fila.notas,
  };
}

async function listar(cliente: SupabaseClient, alumnoId: string, desdeISO: string): Promise<ActividadExtra[]> {
  const { data, error } = await cliente
    .from("actividades_extra")
    .select(COLUMNAS)
    .eq("alumno_id", alumnoId)
    .gte("fecha", desdeISO)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[actividades] listar:", error.message);
    return [];
  }
  return ((data ?? []) as FilaActividad[]).map(aActividad);
}

/** Las actividades del alumno logueado desde `desdeISO` (inclusive), la más reciente primero. */
export async function listarActividadesAlumno(desdeISO: string): Promise<ActividadExtra[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  return listar(supabase, user.id, desdeISO);
}

/** Lo mismo para el panel del profe. Quien llama ya verificó que es admin. */
export async function listarActividadesParaProfe(alumnoId: string, desdeISO: string): Promise<ActividadExtra[]> {
  if (!supabaseAdmin) return [];
  return listar(supabaseAdmin, alumnoId, desdeISO);
}

export type SesionReciente = { id: string; fecha: string; etiqueta: string };

type FilaSesion = {
  id: string;
  created_at: string;
  dia: { numero_semana: number; numero_dia: number; nombre: string | null } | { numero_semana: number; numero_dia: number; nombre: string | null }[] | null;
};

/**
 * Rutinas completadas desde `desdeISO` (día argentino), con el nombre del día
 * para mostrarlas junto a las actividades extra. `comoProfe` usa la service
 * role; si no, el cliente de la sesión del alumno.
 */
export async function listarSesionesRecientes(
  alumnoId: string,
  desdeISO: string,
  comoProfe: boolean,
): Promise<SesionReciente[]> {
  const cliente = comoProfe ? supabaseAdmin : await createClient();
  if (!cliente) return [];
  const { data, error } = await cliente
    .from("sesiones")
    .select("id, created_at, dia:entrenamiento_dias(numero_semana, numero_dia, nombre)")
    .eq("alumno_id", alumnoId)
    .gte("created_at", `${desdeISO}T00:00:00-03:00`)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[actividades] sesiones:", error.message);
    return [];
  }
  return ((data ?? []) as FilaSesion[]).map((fila) => {
    const dia = Array.isArray(fila.dia) ? (fila.dia[0] ?? null) : fila.dia;
    return {
      id: fila.id,
      fecha: fechaISODesdeTimestamp(fila.created_at),
      etiqueta: etiquetaSesion(
        dia ? { numeroSemana: dia.numero_semana, numeroDia: dia.numero_dia, nombre: dia.nombre } : null,
      ),
    };
  });
}
