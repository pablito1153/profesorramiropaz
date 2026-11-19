import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export type MediaEjercicio = { id: string; tipo: "imagen" | "youtube"; url: string; orden: number };
export type EjercicioConMedia = {
  id: string;
  nombre: string;
  /** El id manda: `categoria` es su nombre, resuelto por el join, para mostrar. */
  categoriaId: string | null;
  categoria: string | null;
  favorito: boolean;
  /** ISO de `created_at`. No se muestra: sólo ordena la planilla. */
  creadoEn: string;
  media: MediaEjercicio[];
  /**
   * Lo que el profe repite siempre para este ejercicio. Se copia a
   * `rutina_ejercicios.observaciones` al agregarlo a un día nuevo (ver
   * `nuevoDesdeCatalogo` en el constructor) — es una copia, no una
   * referencia: cambiarlo acá no toca lo ya asignado, y viceversa.
   */
  comentarioDefault: string | null;
};

const BUCKET = "ejercicio-media";
const MAX_MEDIA_POR_EJERCICIO = 4;

function urlPublica(path: string): string {
  return supabaseAdmin!.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Extrae el ID de video de una URL de YouTube en cualquiera de sus formatos habituales. */
export function extraerYoutubeId(url: string): string | null {
  const patrones = [
    /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
  ];
  for (const patron of patrones) {
    const match = url.match(patron);
    if (match) return match[1];
  }
  return null;
}

type FilaEjercicio = {
  id: string;
  nombre: string;
  favorito: boolean;
  created_at: string;
  comentario_default: string | null;
  categorias: { id: string; nombre: string } | { id: string; nombre: string }[] | null;
  ejercicio_media: { id: string; tipo: "imagen" | "youtube"; valor: string; orden: number }[] | null;
};

/** Exportada para poder probar el mapeo sin ir a la base. */
export function mapearFilaEjercicio(fila: FilaEjercicio): EjercicioConMedia {
  const categoria = Array.isArray(fila.categorias) ? fila.categorias[0] : fila.categorias;
  return {
    id: fila.id,
    nombre: fila.nombre,
    categoriaId: categoria?.id ?? null,
    categoria: categoria?.nombre ?? null,
    favorito: fila.favorito,
    creadoEn: fila.created_at,
    comentarioDefault: fila.comentario_default,
    media: (fila.ejercicio_media ?? [])
      .map((m) => ({ id: m.id, tipo: m.tipo, url: m.tipo === "imagen" ? urlPublica(m.valor) : m.valor, orden: m.orden }))
      .sort((a, b) => a.orden - b.orden),
  };
}

export async function listarEjerciciosConMedia(): Promise<EjercicioConMedia[]> {
  if (!supabaseAdmin) return [];

  // PostgREST corta en 1000 filas por pedido: se pide por páginas.
  const PAGINA = 1000;
  const filas: unknown[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data } = await supabaseAdmin
      .from("ejercicios")
      .select(
        "id, nombre, favorito, created_at, comentario_default, categorias(id, nombre), ejercicio_media(id, tipo, valor, orden)",
      )
      // Más nuevos primero, que es el orden con el que abre la planilla.
      .order("created_at", { ascending: false })
      .order("id")
      .range(desde, desde + PAGINA - 1);
    filas.push(...(data ?? []));
    if (!data || data.length < PAGINA) break;
  }

  return filas.map((row) => mapearFilaEjercicio(row as never));
}

export async function crearEjercicio(
  nombre: string,
  categoriaId: string | null,
): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin
    .from("ejercicios")
    .insert({ nombre, categoria_id: categoriaId })
    .select("id")
    .single();
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe un ejercicio con ese nombre." : "No se pudo crear el ejercicio.",
    };
  }
  return { id: data.id };
}

export async function editarEjercicio(
  id: string,
  nombre: string,
  categoriaId: string | null,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin
    .from("ejercicios")
    .update({ nombre, categoria_id: categoriaId })
    .eq("id", id);
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe un ejercicio con ese nombre." : "No se pudo actualizar.",
    };
  }
  return { ok: true };
}

/**
 * Reemplaza el video de YouTube del ejercicio: la planilla muestra uno solo por
 * fila (968 de 977 ejercicios tienen exactamente uno), así que editar esa celda
 * pisa el que estuviera en vez de acumular.
 */
export async function reemplazarVideoYoutube(
  ejercicioId: string,
  url: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const videoId = extraerYoutubeId(url);
  if (!videoId) return { error: "Ese link de YouTube no es válido." };

  await supabaseAdmin.from("ejercicio_media").delete().eq("ejercicio_id", ejercicioId).eq("tipo", "youtube");

  return insertarMedia(ejercicioId, "youtube", videoId);
}

/** `null` y no cadena vacía: así "sin comentario" es indistinguible de "todavía no se cargó ninguno". */
export async function editarComentarioDefault(
  id: string,
  comentario: string | null,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("ejercicios").update({ comentario_default: comentario }).eq("id", id);
  if (error) return { error: "No se pudo guardar el comentario." };

  return { ok: true };
}

export async function alternarFavorito(id: string, favorito: boolean): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("ejercicios").update({ favorito }).eq("id", id);
  if (error) return { error: "No se pudo actualizar el favorito." };

  return { ok: true };
}

export async function eliminarEjercicio(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: media } = await supabaseAdmin
    .from("ejercicio_media")
    .select("tipo, valor")
    .eq("ejercicio_id", id);

  const { error } = await supabaseAdmin.from("ejercicios").delete().eq("id", id);
  if (error) {
    return { error: "No se pudo eliminar: puede estar usado en alguna rutina o sesión ya registrada." };
  }

  const rutasStorage = (media ?? []).filter((m) => m.tipo === "imagen").map((m) => m.valor);
  if (rutasStorage.length > 0) {
    await supabaseAdmin.storage.from(BUCKET).remove(rutasStorage);
  }
  return { ok: true };
}

export async function agregarMediaImagen(
  ejercicioId: string,
  archivo: Blob,
  extension: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const cupo = await verificarCupo(ejercicioId);
  if (cupo) return cupo;

  const path = `${ejercicioId}/${crypto.randomUUID()}.${extension}`;
  const { error: errorSubida } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, archivo, { contentType: "image/webp" });
  if (errorSubida) return { error: "No se pudo subir el archivo." };

  const inserted = await insertarMedia(ejercicioId, "imagen", path);
  if ("error" in inserted) {
    await supabaseAdmin.storage.from(BUCKET).remove([path]);
    return inserted;
  }
  return { ok: true };
}

export async function agregarMediaYoutube(
  ejercicioId: string,
  url: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const videoId = extraerYoutubeId(url);
  if (!videoId) return { error: "Ese link de YouTube no es válido." };

  const cupo = await verificarCupo(ejercicioId);
  if (cupo) return cupo;

  return insertarMedia(ejercicioId, "youtube", videoId);
}

async function verificarCupo(ejercicioId: string): Promise<{ error: string } | null> {
  const { count } = await supabaseAdmin!
    .from("ejercicio_media")
    .select("*", { count: "exact", head: true })
    .eq("ejercicio_id", ejercicioId);
  if ((count ?? 0) >= MAX_MEDIA_POR_EJERCICIO) {
    return { error: `Ya hay ${MAX_MEDIA_POR_EJERCICIO} archivos cargados para este ejercicio (el máximo).` };
  }
  return null;
}

async function insertarMedia(
  ejercicioId: string,
  tipo: "imagen" | "youtube",
  valor: string,
): Promise<{ ok: true } | { error: string }> {
  const { data: existentes } = await supabaseAdmin!
    .from("ejercicio_media")
    .select("orden")
    .eq("ejercicio_id", ejercicioId)
    .order("orden", { ascending: false })
    .limit(1);
  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin!
    .from("ejercicio_media")
    .insert({ ejercicio_id: ejercicioId, tipo, valor, orden: siguienteOrden });
  if (error) return { error: "No se pudo guardar el archivo." };

  return { ok: true };
}

export async function eliminarMedia(mediaId: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: fila } = await supabaseAdmin
    .from("ejercicio_media")
    .select("tipo, valor")
    .eq("id", mediaId)
    .single();
  if (!fila) return { error: "No se encontró el archivo." };

  const { error } = await supabaseAdmin.from("ejercicio_media").delete().eq("id", mediaId);
  if (error) return { error: "No se pudo eliminar." };

  if (fila.tipo === "imagen") {
    await supabaseAdmin.storage.from(BUCKET).remove([fila.valor]);
  }
  return { ok: true };
}
