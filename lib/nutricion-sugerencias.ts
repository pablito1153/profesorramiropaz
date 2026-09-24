import "server-only";
import { createClient } from "./supabase/server";

export type EstadoSugerencia = "pendiente" | "aceptada" | "rechazada";

export type SugerenciaReceta = {
  id: string;
  nombre: string;
  ingredientes: string[];
  pasos: string[];
  estado: EstadoSugerencia;
  notaAdmin: string | null;
  recetaId: string | null;
  /** Solo para la vista de admin — el alumno la conoce de sobra, no hace falta traerla en su propia lista. */
  alumno?: { nombre: string; email: string };
  creadaEn: string;
};

const SELECT_SUGERENCIA = `
  id, nombre, ingredientes, pasos, estado, nota_admin, receta_id, created_at,
  alumno:alumnos(nombre, email)
`;

type UnoOMuchos<T> = T | T[] | null;

type FilaSugerencia = {
  id: string;
  nombre: string;
  ingredientes: string[];
  pasos: string[];
  estado: EstadoSugerencia;
  nota_admin: string | null;
  receta_id: string | null;
  created_at: string;
  alumno: UnoOMuchos<{ nombre: string; email: string }>;
};

function mapear(fila: FilaSugerencia): SugerenciaReceta {
  const alumno = Array.isArray(fila.alumno) ? fila.alumno[0] : fila.alumno;
  return {
    id: fila.id,
    nombre: fila.nombre,
    ingredientes: fila.ingredientes,
    pasos: fila.pasos,
    estado: fila.estado,
    notaAdmin: fila.nota_admin,
    recetaId: fila.receta_id,
    creadaEn: fila.created_at,
    alumno: alumno ? { nombre: alumno.nombre, email: alumno.email } : undefined,
  };
}

/** Todas las sugerencias, para el panel de admin — RLS ya las scopea a "todas" solo si quien pide es admin. */
export async function listarSugerenciasAdmin(): Promise<SugerenciaReceta[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_sugerencias")
    .select(SELECT_SUGERENCIA)
    .order("estado", { ascending: true }) // "aceptada" < "pendiente" < "rechazada" alfabético: no es el orden que queremos, se reordena en el cliente.
    .order("created_at", { ascending: false });
  if (error) {
    console.error("[nutricion-sugerencias] listar admin:", error.message);
    throw new Error("No se pudieron cargar las sugerencias.");
  }

  return (data ?? []).map((fila) => mapear(fila as unknown as FilaSugerencia));
}

/** Cuántas sugerencias están pendientes de revisión — para el badge del link en /admin/nutricion. */
export async function contarSugerenciasPendientes(): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;

  const { count, error } = await supabase
    .from("nutricion_sugerencias")
    .select("id", { count: "exact", head: true })
    .eq("estado", "pendiente");
  if (error) return 0;
  return count ?? 0;
}

/** Una sugerencia puntual, para prellenar el formulario de "nueva receta" al formalizarla. */
export async function obtenerSugerenciaAdmin(id: string): Promise<SugerenciaReceta | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("nutricion_sugerencias")
    .select(SELECT_SUGERENCIA)
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("[nutricion-sugerencias] obtener:", error.message);
    return null;
  }
  return data ? mapear(data as unknown as FilaSugerencia) : null;
}

