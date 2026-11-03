/**
 * Fotos de perfil: lo que comparten el servidor y el navegador.
 * Las fotos viven en el bucket privado `fotos-perfil`, en la carpeta de su
 * dueño: `alumnos/{id}/…` o `admins/{id}/…`.
 */

export type QuienFoto = "alumnos" | "admins";

export type CaraAdmin = { url: string | null; nombre: string };

/** Las caras de una conversación: links firmados, o null si no hay foto. */
export type FotosConversacion = {
  alumno: string | null;
  /** Todos los admins, por id: su foto (si tiene) y su nombre (para las iniciales). */
  admins: Record<string, CaraAdmin>;
  /** El responsable actual del alumno: la cara de los mensajes del profe que no guardaron autor. */
  responsableId: string | null;
};

export const SIN_FOTOS: FotosConversacion = { alumno: null, admins: {}, responsableId: null };

/** Tamaño del lado de la foto que se guarda (cuadrada). */
export const LADO_FOTO_PERFIL = 320;
/** Igual que el `file_size_limit` del bucket. */
export const MAX_BYTES_FOTO_PERFIL = 1024 * 1024;

export function rutaFotoPerfilValida(quien: QuienFoto, id: string, path: string): boolean {
  if (!id || path.includes("..")) return false;
  return path.startsWith(`${quien}/${id}/`) && /\.(webp|jpg)$/.test(path);
}

/** La cara de quien escribió un mensaje del profe: su autor y, si no se guardó, el responsable. */
export function caraDelProfe(fotos: FotosConversacion, autorAdminId: string | null): CaraAdmin | null {
  const id = autorAdminId ?? fotos.responsableId;
  return id ? (fotos.admins[id] ?? null) : null;
}

/** "Ana María Pérez" → "AM". Hasta dos iniciales, para cuando no hay foto. */
export function inicialesNombre(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}
