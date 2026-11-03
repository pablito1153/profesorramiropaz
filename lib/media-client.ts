/**
 * Compresión 100% en el navegador antes de subir: imágenes a WebP (canvas
 * nativo). Prioridad: ahorrar espacio en Supabase Storage.
 */

/** Dibuja la imagen en un canvas de a lo sumo `maxDimension` px de lado. */
async function aCanvas(file: File, maxDimension: number): Promise<HTMLCanvasElement> {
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
  return canvas;
}

/**
 * Codifica el canvas. Ojo: si el navegador no sabe el formato pedido no falla,
 * devuelve otro (Safari cae a PNG con WebP), así que el tipo real es `blob.type`.
 */
function codificar(canvas: HTMLCanvasElement, tipo: string, calidad: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir la imagen."))),
      tipo,
      calidad,
    );
  });
}

/** Redimensiona (máx. 1280px de lado) y comprime una imagen a WebP. */
export async function comprimirImagen(file: File, maxDimension = 1280, calidad = 0.82): Promise<Blob> {
  return codificar(await aCanvas(file, maxDimension), "image/webp", calidad);
}

/**
 * Como `comprimirImagen`, pero nunca devuelve un PNG pesado: si el navegador
 * no puede codificar WebP (Safari en iPhone), comprime a JPEG con la misma
 * calidad. El resultado es siempre `image/webp` o `image/jpeg`.
 */
export async function comprimirFoto(file: File, maxDimension = 1280, calidad = 0.82): Promise<Blob> {
  return webpOJpeg(await aCanvas(file, maxDimension), calidad);
}

async function webpOJpeg(canvas: HTMLCanvasElement, calidad: number): Promise<Blob> {
  const webp = await codificar(canvas, "image/webp", calidad);
  if (webp.type === "image/webp") return webp;
  return codificar(canvas, "image/jpeg", calidad);
}

/**
 * Para fotos de perfil: recorta el cuadrado del centro, lo lleva a `lado` px
 * y lo comprime (WebP, o JPEG en Safari). Un círculo muestra justo ese centro.
 */
export async function fotoCuadrada(file: File, lado = 320, calidad = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const corte = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen.");
  ctx.drawImage(bitmap, (bitmap.width - corte) / 2, (bitmap.height - corte) / 2, corte, corte, 0, 0, lado, lado);
  bitmap.close();
  return webpOJpeg(canvas, calidad);
}
