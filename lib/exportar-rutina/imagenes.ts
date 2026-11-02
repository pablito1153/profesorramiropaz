import sharp from "sharp";
import type { Estilo } from "./tipos";

/**
 * Fotos para el PDF. Las del catálogo pueden ser WebP (react-pdf no las lee) y
 * pesan de más para mandar por WhatsApp: se bajan, se pasan a JPEG y se
 * reducen al tamaño con que se van a imprimir.
 */

/** Lado mayor en píxeles: lo que se imprime en cada estilo, con un poco de margen para el papel. */
const LADO_MAXIMO: Record<Estilo, number> = { profesional: 420, "lectura-facil": 1000 };
const CALIDAD_JPEG = 72;
const MAX_BYTES_DESCARGA = 10 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const SIMULTANEAS = 6;

export async function prepararFoto(original: Buffer, estilo: Estilo): Promise<Buffer> {
  return sharp(original, { failOn: "none" })
    .rotate() // respeta la orientación de la cámara
    .resize({ width: LADO_MAXIMO[estilo], height: LADO_MAXIMO[estilo], fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }) // un PNG/WebP con transparencia no queda negro
    .jpeg({ quality: CALIDAD_JPEG, mozjpeg: true })
    .toBuffer();
}

export type Descargador = (url: string) => Promise<Buffer | null>;

/** Baja una imagen con tope de tiempo y de tamaño. Si algo sale mal devuelve null: esa foto simplemente no va. */
export const descargarImagen: Descargador = async (url) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!r.ok) return null;
    const largo = Number(r.headers.get("content-length") ?? 0);
    if (largo > MAX_BYTES_DESCARGA) return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    return bytes.length > MAX_BYTES_DESCARGA ? null : bytes;
  } catch {
    return null;
  }
};

/**
 * Una sola descarga por URL (el mismo ejercicio aparece en muchos días), en
 * tandas chicas. Una foto que falla o no se puede decodificar queda afuera y
 * el ejercicio se dibuja sin foto: nunca rompe el documento.
 *
 * `origenPermitido` evita que una URL rara guardada en la base haga que el
 * servidor baje cosas de cualquier lado: sólo se aceptan las del Storage propio.
 */
export async function prepararFotos(
  urls: Iterable<string>,
  estilo: Estilo,
  opciones: { origenPermitido: string | null; descargar?: Descargador },
): Promise<Map<string, Buffer>> {
  const descargar = opciones.descargar ?? descargarImagen;
  const unicas = [...new Set(urls)].filter((u) => {
    try {
      return opciones.origenPermitido === null || new URL(u).origin === opciones.origenPermitido;
    } catch {
      return false;
    }
  });

  const listas = new Map<string, Buffer>();
  for (let i = 0; i < unicas.length; i += SIMULTANEAS) {
    await Promise.all(
      unicas.slice(i, i + SIMULTANEAS).map(async (url) => {
        const bytes = await descargar(url);
        if (!bytes) return;
        try {
          listas.set(url, await prepararFoto(bytes, estilo));
        } catch {
          // imagen corrupta o formato raro: sin foto
        }
      }),
    );
  }
  return listas;
}
