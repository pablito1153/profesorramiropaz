/**
 * Compresión 100% en el navegador antes de subir: imágenes a WebP (canvas
 * nativo). Prioridad: ahorrar espacio en Supabase Storage.
 */

/** Redimensiona (máx. 1280px de lado) y comprime una imagen a WebP. */
export async function comprimirImagen(file: File, maxDimension = 1280, calidad = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const ancho = Math.round(bitmap.width * escala);
  const alto = Math.round(bitmap.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen.");
  ctx.drawImage(bitmap, 0, 0, ancho, alto);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir la imagen."))),
      "image/webp",
      calidad,
    );
  });
}
