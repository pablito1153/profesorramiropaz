/** Tope de las imágenes de Nutrición (recetas y fichas de suplementos), ya comprimidas en el navegador. */
export const MAX_IMAGEN_NUTRICION_BYTES = 3 * 1024 * 1024;

/** Chequea la firma real del archivo (RIFF….WEBP), no sólo el `type` que manda el navegador. */
export async function esWebp(archivo: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await archivo.slice(0, 12).arrayBuffer());
  return (
    bytes.length === 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  );
}
