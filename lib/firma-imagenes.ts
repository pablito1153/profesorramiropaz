import "server-only";
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Links firmados estables para imágenes de buckets privados.
 *
 * Firmar en cada render daba un link distinto por visita (el token cambia),
 * así que Vercel volvía a procesar la imagen cada vez: nunca había un acierto
 * en su caché y se gastaba una transformación por imagen y por página.
 * Ahora el link de cada imagen se guarda en la caché de datos de Next con
 * validez larga y se reusa: Vercel la procesa una vez y después la sirve
 * desde su caché (ver `images.minimumCacheTTL` en next.config.ts).
 *
 * Se firma con el cliente de servicio porque adentro de `unstable_cache` no
 * hay cookies. No abre nada: quien llama sólo pasa rutas que ya leyó con los
 * permisos del usuario (ej. imágenes de recetas publicadas).
 */

/** Cuánto vale el link firmado. */
export const VALIDEZ_FIRMA_SEGUNDOS = 60 * 60 * 24 * 30;
/** Cada cuánto se renueva en la caché: siempre antes de que venza. */
export const RENOVAR_FIRMA_SEGUNDOS = 60 * 60 * 24 * 20;
/** Un link guardado con menos de esto de vida no se usa (la caché pudo quedar sin renovar). */
const MARGEN_MINIMO_MS = 60 * 60 * 1000;

type Firma = { url: string; vence: number };

/**
 * Devuelve `firmar(path, respaldo)`: el link guardado si todavía le queda
 * vida, o lo que dé `respaldo` (la firma de siempre, en el momento) si no hay
 * cliente de servicio, si Storage falla o si el guardado está por vencer.
 */
export function crearFirmadorCacheado(bucket: string) {
  const firmarGuardado = unstable_cache(
    async (path: string): Promise<Firma> => {
      if (!supabaseAdmin) throw new Error("sin cliente de servicio");
      const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUrl(path, VALIDEZ_FIRMA_SEGUNDOS);
      // Se tira en vez de devolver null: un error no tiene que quedar guardado veinte días.
      if (error || !data?.signedUrl) throw new Error(error?.message ?? "Storage no devolvió el link");
      return { url: data.signedUrl, vence: Date.now() + VALIDEZ_FIRMA_SEGUNDOS * 1000 };
    },
    ["imagen-firmada", bucket],
    { revalidate: RENOVAR_FIRMA_SEGUNDOS },
  );

  return async function firmar(path: string, respaldo: () => Promise<string | null>): Promise<string | null> {
    try {
      const firma = await firmarGuardado(path);
      if (firma.vence - Date.now() > MARGEN_MINIMO_MS) return firma.url;
    } catch (error) {
      console.error(`[firma-imagenes] ${bucket}/${path}:`, error instanceof Error ? error.message : error);
    }
    return respaldo();
  };
}
