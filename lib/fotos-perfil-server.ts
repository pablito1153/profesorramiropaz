import "server-only";
import { crearFirmadorCacheado } from "./firma-imagenes";
import { supabaseAdmin } from "./supabase/admin";
import { formatoFoto } from "./fotos-progreso";
import { MAX_BYTES_FOTO_PERFIL, rutaFotoPerfilValida, type CaraAdmin, type FotosConversacion, type QuienFoto } from "./fotos-perfil";

export const BUCKET_FOTOS_PERFIL = "fotos-perfil";

const firmar = crearFirmadorCacheado(BUCKET_FOTOS_PERFIL);

/**
 * El link firmado de una foto de perfil, o null. Sólo se firma una ruta que
 * está en la carpeta de su dueño: la columna la podría tocar alguien con
 * permiso de UPDATE sobre su fila, y así no sirve para leer fotos ajenas.
 */
export async function urlFotoPerfil(quien: QuienFoto, id: string, path: string | null): Promise<string | null> {
  if (!path || !rutaFotoPerfilValida(quien, id, path) || !supabaseAdmin) return null;
  const cliente = supabaseAdmin;
  return firmar(path, async () => {
    const { data } = await cliente.storage.from(BUCKET_FOTOS_PERFIL).createSignedUrl(path, 60 * 60);
    return data?.signedUrl ?? null;
  });
}

/** La foto de un alumno (para su perfil y su menú). */
export async function fotoPerfilAlumno(alumnoId: string): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("alumnos").select("foto_perfil_path").eq("id", alumnoId).maybeSingle();
  return urlFotoPerfil("alumnos", alumnoId, data?.foto_perfil_path ?? null);
}

/** La foto de un admin (para su menú). */
export async function fotoPerfilAdmin(adminId: string): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("admins").select("foto_perfil_path").eq("id", adminId).maybeSingle();
  return urlFotoPerfil("admins", adminId, data?.foto_perfil_path ?? null);
}

/** La cara de Rami para /demo, que no tiene alumno ni responsable. Null si no se puede leer (quedan las iniciales). */
export async function caraDeRami(): Promise<CaraAdmin | null> {
  const caras = Object.values(await carasDeAdmins());
  return caras.find((c) => c.nombre === "Ramiro Paz") ?? null;
}

/** Todos los admins (son pocos), por id: su foto firmada si tiene y su nombre. */
async function carasDeAdmins(): Promise<Record<string, CaraAdmin>> {
  if (!supabaseAdmin) return {};
  const { data, error } = await supabaseAdmin.from("admins").select("id, nombre, foto_perfil_path");
  if (error) {
    console.error("[fotos-perfil] admins:", error.message);
    return {};
  }
  const pares = await Promise.all(
    (data ?? []).map(async (a: { id: string; nombre: string | null; foto_perfil_path: string | null }) => {
      const url = await urlFotoPerfil("admins", a.id, a.foto_perfil_path);
      return [a.id, { url, nombre: a.nombre ?? "Profe" }] as const;
    }),
  );
  return Object.fromEntries(pares);
}

/**
 * Las caras de la conversación de un alumno: la suya, la de cada admin que
 * escribe y la del responsable (para los mensajes viejos sin autor). Si algo
 * falla, sin fotos: los mensajes muestran iniciales.
 */
export async function obtenerFotosConversacion(alumnoId: string): Promise<FotosConversacion> {
  const vacio: FotosConversacion = { alumno: null, admins: {}, responsableId: null };
  if (!supabaseAdmin) return vacio;
  const [{ data: alumno }, admins] = await Promise.all([
    supabaseAdmin.from("alumnos").select("foto_perfil_path, owner_admin_id").eq("id", alumnoId).maybeSingle(),
    carasDeAdmins(),
  ]);
  return {
    alumno: await urlFotoPerfil("alumnos", alumnoId, alumno?.foto_perfil_path ?? null),
    admins,
    responsableId: alumno?.owner_admin_id ?? null,
  };
}

/** Para la bandeja del profe: las fotos de sus alumnos (los que tienen) y las caras de los admins. */
export async function obtenerFotosBandeja(
  adminId: string,
): Promise<{ alumnos: Record<string, string>; admins: Record<string, CaraAdmin> }> {
  if (!supabaseAdmin) return { alumnos: {}, admins: {} };
  const [{ data, error }, admins] = await Promise.all([
    supabaseAdmin
      .from("alumnos")
      .select("id, foto_perfil_path")
      .eq("owner_admin_id", adminId)
      .not("foto_perfil_path", "is", null),
    carasDeAdmins(),
  ]);
  if (error) console.error("[fotos-perfil] alumnos:", error.message);
  const pares = await Promise.all(
    (data ?? []).map(async (a: { id: string; foto_perfil_path: string | null }) => {
      const url = await urlFotoPerfil("alumnos", a.id, a.foto_perfil_path);
      return url ? ([a.id, url] as const) : null;
    }),
  );
  return { alumnos: Object.fromEntries(pares.filter((p) => p !== null)), admins };
}

export type ResultadoFotoPerfil = { ok: true; url: string | null } | { ok: false; error: string };

/**
 * Guarda la foto nueva de un alumno o admin: valida, sube con un nombre
 * nuevo (así el link firmado cambia y nadie ve la vieja en caché), apunta la
 * columna y recién ahí borra la anterior. Si la columna falla, se borra lo
 * recién subido para no dejar huérfanos.
 */
export async function guardarFotoPerfil(quien: QuienFoto, id: string, archivo: unknown): Promise<ResultadoFotoPerfil> {
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };
  if (!(archivo instanceof Blob) || archivo.size === 0) return { ok: false, error: "Elegí una foto." };
  if (archivo.size > MAX_BYTES_FOTO_PERFIL) return { ok: false, error: "La foto es demasiado pesada. Probá con otra." };
  const formato = formatoFoto(new Uint8Array(await archivo.slice(0, 12).arrayBuffer()));
  if (!formato) return { ok: false, error: "No pudimos leer esa imagen. Probá con otra." };

  const { data: anterior } = await supabaseAdmin.from(quien).select("foto_perfil_path").eq("id", id).maybeSingle();

  const path = `${quien}/${id}/${crypto.randomUUID()}.${formato === "jpeg" ? "jpg" : "webp"}`;
  const subida = await supabaseAdmin.storage
    .from(BUCKET_FOTOS_PERFIL)
    .upload(path, archivo, { contentType: `image/${formato}`, upsert: false, cacheControl: "31536000" });
  if (subida.error) {
    console.error("[fotos-perfil] subir:", subida.error.message);
    return { ok: false, error: "No se pudo subir la foto. Probá de nuevo." };
  }

  // Sólo pisa la foto que se leyó: si otra subida (otra pestaña) ganó en el
  // medio, ésta no actualiza nada y se descarta, en vez de dejar un archivo huérfano.
  const vieja = anterior?.foto_perfil_path ?? null;
  const actualizacion = supabaseAdmin.from(quien).update({ foto_perfil_path: path }).eq("id", id);
  const { data: fila, error } = await (vieja === null
    ? actualizacion.is("foto_perfil_path", null)
    : actualizacion.eq("foto_perfil_path", vieja)
  )
    .select("id")
    .maybeSingle();
  if (error || !fila) {
    await supabaseAdmin.storage.from(BUCKET_FOTOS_PERFIL).remove([path]);
    if (error) console.error("[fotos-perfil] guardar fila:", error.message);
    return {
      ok: false,
      error: error ? "No se pudo guardar la foto. Probá de nuevo." : "La foto cambió mientras se subía. Probá de nuevo.",
    };
  }

  if (vieja && vieja !== path && rutaFotoPerfilValida(quien, id, vieja)) {
    await supabaseAdmin.storage.from(BUCKET_FOTOS_PERFIL).remove([vieja]);
  }
  return { ok: true, url: await urlFotoPerfil(quien, id, path) };
}

/** Saca la foto: la columna vuelve a null y se borra el archivo. */
export async function quitarFotoPerfil(quien: QuienFoto, id: string): Promise<ResultadoFotoPerfil> {
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };
  const { data: anterior } = await supabaseAdmin.from(quien).select("foto_perfil_path").eq("id", id).maybeSingle();
  const { error } = await supabaseAdmin.from(quien).update({ foto_perfil_path: null }).eq("id", id);
  if (error) return { ok: false, error: "No se pudo quitar la foto." };
  const vieja = anterior?.foto_perfil_path;
  if (vieja && rutaFotoPerfilValida(quien, id, vieja)) {
    await supabaseAdmin.storage.from(BUCKET_FOTOS_PERFIL).remove([vieja]);
  }
  return { ok: true, url: null };
}
