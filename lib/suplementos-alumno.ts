import "server-only";
import { createClient } from "./supabase/server";
import { listarTipsPublicados } from "./nutricion-tips";

/** Un suplemento que el alumno puede sumar a su rutina: una ficha publicada de Suplementación. */
export type SuplementoDisponible = {
  tipId: string;
  titulo: string;
  slug: string | null;
  /** Familia de la ficha (ej. "Suplementos para el rendimiento"), para ordenar la lista. */
  familia: string;
};

/** Un suplemento de la rutina del alumno. */
export type SuplementoRutina = {
  id: string;
  tipId: string;
  /** Texto libre del alumno (ej. "5 g con el desayuno"). */
  nota: string | null;
};

export async function listarSuplementosDisponibles(): Promise<SuplementoDisponible[]> {
  const tips = await listarTipsPublicados("suplementacion");
  return tips.map((tip) => ({ tipId: tip.id, titulo: tip.titulo, slug: tip.slug, familia: tip.categoria }));
}

/** La rutina del alumno logueado (RLS ya filtra por dueño), en el orden en que la armó. */
export async function listarRutinaSuplementos(): Promise<SuplementoRutina[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_suplementos_alumno")
    .select("id, tip_id, nota")
    .order("created_at");
  if (error) {
    console.error("[suplementos-alumno] rutina:", error.message);
    throw new Error("No se pudo cargar tu rutina de suplementos.");
  }
  return (data ?? []).map((fila) => ({ id: fila.id, tipId: fila.tip_id, nota: fila.nota }));
}
