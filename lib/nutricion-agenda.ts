import "server-only";
import { createClient } from "./supabase/server";
import { urlFirmada, urlsFirmadas, primero, type EtiquetaNutricion, type UnoOMuchos } from "./nutricion";

/**
 * Versión liviana de una receta para mostrar dentro de la agenda (calendario
 * y detalle de día): sólo lo que hace falta para una tarjeta chica. Sin
 * ingredientes ni pasos, que ahí no se usan — evita traerlos en una consulta
 * que ya se hace una vez por mes completo.
 */
export type RecetaAgendaLigera = {
  id: string;
  slug: string;
  nombre: string;
  imagenUrl: string | null;
  etiquetas: EtiquetaNutricion[];
};

export type ComidaAgenda = {
  id: string;
  /** "YYYY-MM-DD", día de calendario (columna `date`, sin hora ni huso). */
  fecha: string;
  categoriaId: string;
  creadoEn: string;
  /**
   * null si la receta fue borrada, o si el admin la despublicó después de
   * que el alumno la planificara (RLS de `nutricion_recetas` sólo deja leer
   * recetas publicadas). La UI lo trata como "receta ya no disponible", salvo
   * que `textoLibre` venga cargado: ahí es una comida que el alumno escribió a
   * mano (ver `esComidaLibre`) y nunca tuvo receta.
   */
  receta: RecetaAgendaLigera | null;
  /** Lo que el alumno escribió cuando la comida no es una receta de la app; null si es una receta. */
  textoLibre: string | null;
};

/** Exportada: app/nutricion/agenda/actions.ts la reusa tal cual después de un insert, para no mantener el select duplicado en dos archivos. */
export const SELECT_COMIDA_AGENDA = `
  id, fecha, categoria_id, created_at, texto_libre,
  receta:nutricion_recetas(
    id, slug, nombre, imagen_path,
    nutricion_receta_etiquetas(etiqueta:nutricion_etiquetas(id, slug, nombre, orden))
  )
`;

type FilaComidaAgenda = {
  id: string;
  fecha: string;
  categoria_id: string;
  created_at: string;
  texto_libre: string | null;
  // Sin `estado`: la policy de SELECT de nutricion_recetas ya sólo deja
  // leer publicadas, así que si `receta` viene no-null siempre está publicada.
  receta: UnoOMuchos<{
    id: string;
    slug: string;
    nombre: string;
    imagen_path: string | null;
    nutricion_receta_etiquetas: { etiqueta: UnoOMuchos<EtiquetaNutricion> }[] | null;
  }>;
};

/** Exportada para que `guardarComidaAgendaAction` pueda mapear la fila que devuelve el insert con el mismo criterio que una lectura normal. */
export async function mapearFilaComidaAgenda(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  filaCruda: unknown,
  imagenes?: Map<string, string | null>,
): Promise<ComidaAgenda> {
  const fila = filaCruda as FilaComidaAgenda;
  const filaReceta = primero(fila.receta);
  const receta: RecetaAgendaLigera | null = filaReceta
    ? {
        id: filaReceta.id,
        slug: filaReceta.slug,
        nombre: filaReceta.nombre,
        imagenUrl: filaReceta.imagen_path
          ? imagenes?.has(filaReceta.imagen_path)
            ? (imagenes.get(filaReceta.imagen_path) ?? null)
            : await urlFirmada(supabase, filaReceta.imagen_path)
          : null,
        etiquetas: (filaReceta.nutricion_receta_etiquetas ?? [])
          .map((vinculo) => primero(vinculo.etiqueta))
          .filter((valor): valor is EtiquetaNutricion => Boolean(valor))
          .sort((a, b) => a.orden - b.orden),
      }
    : null;

  return {
    id: fila.id,
    fecha: fila.fecha,
    categoriaId: fila.categoria_id,
    creadoEn: fila.created_at,
    receta,
    textoLibre: fila.texto_libre,
  };
}

/**
 * Todas las comidas planificadas por el alumno logueado entre `desde` y
 * `hasta` (ambos "YYYY-MM-DD", inclusive) — pensado para traer un mes
 * calendario completo en una sola consulta. La identidad del alumno la
 * decide RLS (auth.uid()), no un filtro acá: no hace falta duplicar esa
 * condición ni pasar el id como parámetro.
 */
export async function listarAgendaRango(desde: string, hasta: string): Promise<ComidaAgenda[]> {
  const supabase = await createClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("nutricion_agenda")
    .select(SELECT_COMIDA_AGENDA)
    .gte("fecha", desde)
    .lte("fecha", hasta)
    .order("fecha")
    .order("created_at");
  if (error) {
    console.error("[nutricion-agenda] listar rango:", error.message);
    throw new Error("No se pudieron cargar tus comidas.");
  }

  const filas = (data ?? []) as unknown as FilaComidaAgenda[];
  const imagenes = await urlsFirmadas(
    supabase,
    filas.map((fila) => primero(fila.receta)?.imagen_path ?? null),
  );
  return Promise.all(filas.map((fila) => mapearFilaComidaAgenda(supabase, fila, imagenes)));
}
