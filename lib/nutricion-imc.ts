import "server-only";
import { createClient } from "./supabase/server";

export type MedicionImc = {
  id: string;
  pesoKg: number;
  alturaCm: number;
  /** "YYYY-MM-DD", día de calendario en que se cargó la medición. */
  fecha: string;
  creadoEn: string;
};

type FilaMedicionImc = {
  id: string;
  peso_kg: number;
  altura_cm: number;
  fecha: string;
  created_at: string;
};

const COLUMNAS = "id, peso_kg, altura_cm, fecha, created_at";

function mapear(fila: FilaMedicionImc): MedicionImc {
  return {
    id: fila.id,
    pesoKg: Number(fila.peso_kg),
    alturaCm: Number(fila.altura_cm),
    fecha: fila.fecha,
    creadoEn: fila.created_at,
  };
}

/**
 * La medición más reciente del alumno logueado, o null si todavía no cargó
 * ninguna. Trae una sola fila (limit 1): la carga inicial de Nutrición no
 * necesita el historial completo, eso se pide recién al abrir "Ver historial".
 */
export async function obtenerUltimaMedicionImc(): Promise<MedicionImc | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("nutricion_mediciones_imc")
    .select(COLUMNAS)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data ? mapear(data as unknown as FilaMedicionImc) : null;
}

/** Todo el historial del alumno logueado, de la más reciente a la más vieja. */
export async function listarHistorialImc(): Promise<MedicionImc[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_mediciones_imc")
    .select(COLUMNAS)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[nutricion-imc] listar historial:", error.message);
    throw new Error("No se pudo cargar el historial.");
  }

  return (data ?? []).map((fila) => mapear(fila as unknown as FilaMedicionImc));
}
