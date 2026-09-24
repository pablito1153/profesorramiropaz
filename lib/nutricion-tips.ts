import "server-only";
import { createClient } from "./supabase/server";
import type { SeccionTip } from "./tips";

export type EstadoTip = "borrador" | "publicada";

export type TipNutricion = {
  id: string;
  seccion: SeccionTip;
  /** Sólo en la sección "objetivo": a qué objetivo pertenece el tip. */
  objetivoId: string | null;
  categoria: string;
  titulo: string;
  contenido: string;
  orden: number;
  estado: EstadoTip;
  creadoEn: string;
  actualizadoEn: string;
};

type FilaTip = {
  id: string;
  seccion: SeccionTip;
  objetivo_id: string | null;
  categoria: string;
  titulo: string;
  contenido: string;
  orden: number;
  estado: EstadoTip;
  created_at: string;
  updated_at: string;
};

const COLUMNAS = "id, seccion, objetivo_id, categoria, titulo, contenido, orden, estado, created_at, updated_at";

function mapear(fila: FilaTip): TipNutricion {
  return {
    id: fila.id,
    seccion: fila.seccion,
    objetivoId: fila.objetivo_id,
    categoria: fila.categoria,
    titulo: fila.titulo,
    contenido: fila.contenido,
    orden: fila.orden,
    estado: fila.estado,
    creadoEn: fila.created_at,
    actualizadoEn: fila.updated_at,
  };
}

function errorConsulta(nombre: string, error: { message: string } | null): never {
  console.error(`[nutricion-tips] ${nombre}:`, error?.message);
  throw new Error(`No se pudo cargar ${nombre}.`);
}

/** Tips visibles para alumnos: solo publicados de esa sección, ordenados por `orden` (ese orden también define el orden de las categorías agrupadas — ver lib/tips.ts). */
export async function listarTipsPublicados(seccion: SeccionTip): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_tips")
    .select(COLUMNAS)
    .eq("seccion", seccion)
    .eq("estado", "publicada")
    .order("orden");
  if (error) errorConsulta("los tips", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}

/** "Tips para tu objetivo" visibles para alumnos: los publicados de ese objetivo, por `orden`. */
export async function listarTipsDeObjetivo(objetivoId: string): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_tips")
    .select(COLUMNAS)
    .eq("seccion", "objetivo")
    .eq("objetivo_id", objetivoId)
    .eq("estado", "publicada")
    .order("orden");
  if (error) errorConsulta("los tips del objetivo", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}

/**
 * Todos los tips de una sección (borrador y publicada) para el panel admin.
 * En la sección "objetivo", sólo los del objetivo pedido.
 */
export async function listarTipsAdmin(seccion: SeccionTip, objetivoId: string | null = null): Promise<TipNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  let consulta = supabase.from("nutricion_tips").select(COLUMNAS).eq("seccion", seccion);
  if (seccion === "objetivo" && objetivoId) consulta = consulta.eq("objetivo_id", objetivoId);

  const { data, error } = await consulta.order("orden");
  if (error) errorConsulta("los tips del administrador", error);
  return (data ?? []).map((fila) => mapear(fila as unknown as FilaTip));
}
