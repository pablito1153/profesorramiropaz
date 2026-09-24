"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import {
  agregarMediaImagen,
  agregarMediaYoutube,
  alternarFavorito,
  crearEjercicio,
  editarComentarioDefault,
  editarEjercicio,
  eliminarEjercicio,
  eliminarMedia,
  extraerYoutubeId,
  listarEjerciciosConMedia,
  reemplazarVideoYoutube,
} from "@/lib/ejercicios-admin";
import {
  crearCategoria,
  eliminarCategoria,
  listarCategorias,
  renombrarCategoria,
} from "@/lib/categorias-admin";

export async function listarEjerciciosConMediaAction() {
  if (!(await getAdminActual())) return [];
  return listarEjerciciosConMedia();
}

export async function listarCategoriasAction() {
  if (!(await getAdminActual())) return [];
  return listarCategorias();
}

export type CrearEjercicioState = { ok: true } | { ok: false; error: string } | undefined;

export async function crearEjercicioAction(
  _state: CrearEjercicioState,
  formData: FormData,
): Promise<CrearEjercicioState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const categoriaId = String(formData.get("categoriaId") ?? "").trim();
  const youtubeUrl = String(formData.get("youtubeUrl") ?? "").trim();
  if (!nombre) return { ok: false, error: "Escribí un nombre." };
  if (youtubeUrl && !extraerYoutubeId(youtubeUrl)) {
    return { ok: false, error: "Ese link de YouTube no es válido." };
  }

  const resultado = await crearEjercicio(nombre, categoriaId || null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  if (youtubeUrl) {
    const media = await agregarMediaYoutube(resultado.id, youtubeUrl);
    if ("error" in media) {
      return { ok: false, error: `El ejercicio se creó, pero no se pudo agregar el video: ${media.error}` };
    }
  }

  revalidatePath("/admin/entrenamientos/ejercicios");
  return { ok: true };
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function editarEjercicioAction(
  id: string,
  nombre: string,
  categoriaId: string | null,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const limpio = nombre.trim();
  if (!limpio) return { ok: false, error: "El nombre no puede estar vacío." };

  const resultado = await editarEjercicio(id, limpio, categoriaId || null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/admin/entrenamientos");
  return { ok: true };
}

export async function editarComentarioDefaultAction(id: string, comentario: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await editarComentarioDefault(id, comentario.trim() || null);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/admin/entrenamientos");
  return { ok: true };
}

/** Pisa el video de la fila. La planilla muestra uno solo por ejercicio. */
export async function reemplazarVideoAction(ejercicioId: string, url: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!ejercicioId) return { ok: false, error: "Faltan datos." };

  const resultado = await reemplazarVideoYoutube(ejercicioId, url.trim());
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/entrenamientos");
  return { ok: true };
}

export async function crearCategoriaAction(nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const limpio = nombre.trim();
  if (!limpio) return { ok: false, error: "Escribí un nombre." };

  const resultado = await crearCategoria(limpio);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  return { ok: true };
}

export async function renombrarCategoriaAction(id: string, nombre: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const limpio = nombre.trim();
  if (!limpio) return { ok: false, error: "El nombre no puede estar vacío." };

  const resultado = await renombrarCategoria(id, limpio);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/admin/entrenamientos");
  return { ok: true };
}

/**
 * Los ejercicios de la categoría NO se borran: quedan huérfanos. Lo hace el
 * `ON DELETE SET NULL` de la FK, no este código.
 */
export async function eliminarCategoriaAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarCategoria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/admin/entrenamientos");
  return { ok: true };
}

export async function alternarFavoritoAction(id: string, favorito: boolean): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await alternarFavorito(id, favorito);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/admin/entrenamientos");
  return { ok: true };
}

export async function eliminarEjercicioAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarEjercicio(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  return { ok: true };
}

export async function subirMediaAction(formData: FormData): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const archivo = formData.get("archivo");

  if (!ejercicioId || !(archivo instanceof Blob)) {
    return { ok: false, error: "Faltan datos." };
  }

  // La extensión ya no llega del formulario: iba directo al path del archivo
  // en un bucket público, así que una llamada a mano podía dejar un .html o
  // .svg servido desde nuestro dominio de Storage. El cliente siempre
  // comprime a WebP antes de subir (ver lib/media-client.ts), así que el
  // valor correcto es constante y lo fija el servidor.
  const resultado = await agregarMediaImagen(ejercicioId, archivo, "webp");
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/entrenamientos");
  return { ok: true };
}

export async function agregarYoutubeAction(_state: AccionState, formData: FormData): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const ejercicioId = String(formData.get("ejercicioId") ?? "");
  const url = String(formData.get("url") ?? "").trim();

  if (!ejercicioId || !url) return { ok: false, error: "Pegá un link de YouTube." };

  const resultado = await agregarMediaYoutube(ejercicioId, url);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/entrenamientos");
  return { ok: true };
}

export async function eliminarMediaAction(mediaId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarMedia(mediaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/ejercicios");
  revalidatePath("/entrenamientos");
  return { ok: true };
}
