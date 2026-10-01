import "server-only";
import { createClient } from "./supabase/server";
import { crearFirmadorCacheado } from "./firma-imagenes";
import { esUnidad, type IngredienteReceta } from "./ingredientes";

export const BUCKET_NUTRICION = "nutricion-recetas";

export type EstadoReceta = "borrador" | "publicada";

export type ObjetivoNutricion = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string;
  orden: number;
};

export type CategoriaNutricion = {
  id: string;
  slug: string;
  nombre: string;
  orden: number;
};

export type EtiquetaNutricion = CategoriaNutricion;

export type RecetaNutricion = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string;
  imagenPath: string | null;
  imagenUrl: string | null;
  videoUrl: string | null;
  estado: EstadoReceta;
  creadoEn: string;
  actualizadoEn: string;
  objetivos: ObjetivoNutricion[];
  categorias: CategoriaNutricion[];
  etiquetas: EtiquetaNutricion[];
  ingredientes: IngredienteReceta[];
  pasos: { id: string; descripcion: string; orden: number }[];
};

export type CatalogosNutricion = {
  objetivos: ObjetivoNutricion[];
  categorias: CategoriaNutricion[];
  etiquetas: EtiquetaNutricion[];
};

const SELECT_RECETA = `
  id, slug, nombre, descripcion, imagen_path, video_url, estado, created_at, updated_at,
  nutricion_ingredientes(id, nombre, orden, cantidad, unidad),
  nutricion_pasos(id, descripcion, orden),
  nutricion_receta_objetivos(objetivo:nutricion_objetivos(id, slug, nombre, descripcion, orden)),
  nutricion_receta_categorias(categoria:nutricion_categorias(id, slug, nombre, orden)),
  nutricion_receta_etiquetas(etiqueta:nutricion_etiquetas(id, slug, nombre, orden))
`;

/** Exportado: lib/nutricion-agenda.ts arma sus propias filas (select más liviano) y necesita el mismo desempaquetado de relaciones embebidas de Supabase. */
export type UnoOMuchos<T> = T | T[] | null;

type FilaReceta = {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string;
  imagen_path: string | null;
  video_url: string | null;
  estado: EstadoReceta;
  created_at: string;
  updated_at: string;
  nutricion_ingredientes:
    | { id: string; nombre: string; orden: number; cantidad: number | string | null; unidad: string | null }[]
    | null;
  nutricion_pasos: { id: string; descripcion: string; orden: number }[] | null;
  nutricion_receta_objetivos: { objetivo: UnoOMuchos<ObjetivoNutricion> }[] | null;
  nutricion_receta_categorias: { categoria: UnoOMuchos<CategoriaNutricion> }[] | null;
  nutricion_receta_etiquetas: { etiqueta: UnoOMuchos<EtiquetaNutricion> }[] | null;
};

export function primero<T>(valor: UnoOMuchos<T>): T | null {
  return Array.isArray(valor) ? valor[0] ?? null : valor;
}

/** Links estables por imagen (ver lib/firma-imagenes.ts): Vercel procesa cada una una sola vez. */
const firmarImagen = crearFirmadorCacheado(BUCKET_NUTRICION);

/** Firma de respaldo, con la sesión del usuario y por una hora (lo de antes). */
async function firmaDirecta(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  path: string,
): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET_NUTRICION).createSignedUrl(path, 60 * 60);
  if (error) {
    console.error("[nutricion] firmar imagen:", error.message);
    return null;
  }
  return data.signedUrl;
}

/**
 * Exportada para lib/nutricion-agenda.ts, que arma su propia fila liviana (sin
 * ingredientes/pasos) y necesita firmar la imagen igual que acá. Sólo se le
 * pasan rutas ya leídas con los permisos del usuario (recetas que puede ver).
 */
export async function urlFirmada(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  path: string | null,
): Promise<string | null> {
  if (!path) return null;
  return firmarImagen(path, () => firmaDirecta(supabase, path));
}

/** Firma rutas únicas (cada una con su link guardado) y conserva los fallos como null. */
export async function urlsFirmadas(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  paths: (string | null)[],
): Promise<Map<string, string | null>> {
  const unicos = [...new Set(paths.filter((path): path is string => Boolean(path)))];
  const firmadas = await Promise.all(unicos.map((path) => urlFirmada(supabase, path)));
  return new Map(unicos.map((path, indice) => [path, firmadas[indice]]));
}

async function mapearReceta(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  fila: FilaReceta,
  imagenes?: Map<string, string | null>,
): Promise<RecetaNutricion> {
  const objetivos = (fila.nutricion_receta_objetivos ?? [])
    .map((vinculo) => primero(vinculo.objetivo))
    .filter((valor): valor is ObjetivoNutricion => Boolean(valor))
    .sort((a, b) => a.orden - b.orden);
  const categorias = (fila.nutricion_receta_categorias ?? [])
    .map((vinculo) => primero(vinculo.categoria))
    .filter((valor): valor is CategoriaNutricion => Boolean(valor))
    .sort((a, b) => a.orden - b.orden);
  const etiquetas = (fila.nutricion_receta_etiquetas ?? [])
    .map((vinculo) => primero(vinculo.etiqueta))
    .filter((valor): valor is EtiquetaNutricion => Boolean(valor))
    .sort((a, b) => a.orden - b.orden);

  return {
    id: fila.id,
    slug: fila.slug,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    imagenPath: fila.imagen_path,
    imagenUrl: fila.imagen_path
      ? imagenes?.has(fila.imagen_path)
        ? (imagenes.get(fila.imagen_path) ?? null)
        : await urlFirmada(supabase, fila.imagen_path)
      : null,
    videoUrl: fila.video_url,
    estado: fila.estado,
    creadoEn: fila.created_at,
    actualizadoEn: fila.updated_at,
    objetivos,
    categorias,
    etiquetas,
    // `numeric` puede llegar como string desde PostgREST; la unidad se valida
    // igual que en el CHECK de la base por si llega algo que la UI no conoce.
    ingredientes: [...(fila.nutricion_ingredientes ?? [])]
      .sort((a, b) => a.orden - b.orden)
      .map((item) => ({
        id: item.id,
        nombre: item.nombre,
        orden: item.orden,
        cantidad: item.cantidad === null ? null : Number(item.cantidad),
        unidad: esUnidad(item.unidad) ? item.unidad : null,
      })),
    pasos: [...(fila.nutricion_pasos ?? [])].sort((a, b) => a.orden - b.orden),
  };
}

function errorConsulta(nombre: string, error: { message: string } | null): never {
  console.error(`[nutricion] ${nombre}:`, error?.message);
  throw new Error(`No se pudo cargar ${nombre}.`);
}

export async function listarCatalogosNutricion(): Promise<CatalogosNutricion> {
  const supabase = await createClient();
  if (!supabase) return { objetivos: [], categorias: [], etiquetas: [] };

  const [objetivos, categorias, etiquetas] = await Promise.all([
    supabase.from("nutricion_objetivos").select("id, slug, nombre, descripcion, orden").order("orden"),
    supabase.from("nutricion_categorias").select("id, slug, nombre, orden").order("orden"),
    supabase.from("nutricion_etiquetas").select("id, slug, nombre, orden").order("orden"),
  ]);

  if (objetivos.error) errorConsulta("los objetivos", objetivos.error);
  if (categorias.error) errorConsulta("las categorías", categorias.error);
  if (etiquetas.error) errorConsulta("las etiquetas", etiquetas.error);

  return {
    objetivos: (objetivos.data ?? []) as ObjetivoNutricion[],
    categorias: (categorias.data ?? []) as CategoriaNutricion[],
    etiquetas: (etiquetas.data ?? []) as EtiquetaNutricion[],
  };
}

export async function listarRecetasPublicadas(objetivoId?: string): Promise<RecetaNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  let query = supabase
    .from("nutricion_recetas")
    .select(
      objetivoId
        ? `${SELECT_RECETA}, filtro_objetivo:nutricion_receta_objetivos!inner(objetivo_id)`
        : SELECT_RECETA,
    )
    .eq("estado", "publicada")
    .order("nombre");

  if (objetivoId) query = query.eq("filtro_objetivo.objetivo_id", objetivoId);

  const { data, error } = await query;
  if (error) errorConsulta("las recetas", error);
  const filas = (data ?? []) as unknown as FilaReceta[];
  const imagenes = await urlsFirmadas(supabase, filas.map((fila) => fila.imagen_path));
  return Promise.all(
    filas.map((fila) => mapearReceta(supabase, fila, imagenes)),
  );
}

export async function listarRecetasAdmin(): Promise<RecetaNutricion[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_recetas")
    .select(SELECT_RECETA)
    .order("updated_at", { ascending: false });
  if (error) errorConsulta("las recetas del administrador", error);
  const filas = (data ?? []) as unknown as FilaReceta[];
  const imagenes = await urlsFirmadas(supabase, filas.map((fila) => fila.imagen_path));
  return Promise.all(
    filas.map((fila) => mapearReceta(supabase, fila, imagenes)),
  );
}

export async function obtenerObjetivoNutricion(slug: string): Promise<ObjetivoNutricion | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("nutricion_objetivos")
    .select("id, slug, nombre, descripcion, orden")
    .eq("slug", slug)
    .maybeSingle();
  if (error) errorConsulta("el objetivo", error);
  return (data as ObjetivoNutricion | null) ?? null;
}

export async function obtenerRecetaPublicada(slug: string): Promise<RecetaNutricion | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("nutricion_recetas")
    .select(SELECT_RECETA)
    .eq("slug", slug)
    .eq("estado", "publicada")
    .maybeSingle();
  if (error) errorConsulta("la receta", error);
  return data ? await mapearReceta(supabase, data as unknown as FilaReceta) : null;
}

export async function obtenerRecetaAdmin(id: string): Promise<RecetaNutricion | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("nutricion_recetas")
    .select(SELECT_RECETA)
    .eq("id", id)
    .maybeSingle();
  if (error) errorConsulta("la receta del administrador", error);
  return data ? await mapearReceta(supabase, data as unknown as FilaReceta) : null;
}
