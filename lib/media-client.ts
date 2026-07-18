/**
 * Compresión 100% en el navegador antes de subir: imágenes a WebP (canvas
 * nativo) y video a MP4 chico (ffmpeg.wasm, cargado en el momento solo
 * cuando hace falta — no infla el bundle de la app). Prioridad: ahorrar
 * espacio en Supabase Storage.
 */

const FFMPEG_CORE_BASE = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";

let ffmpegPromise: Promise<import("@ffmpeg/ffmpeg").FFmpeg> | null = null;

async function obtenerFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      const { toBlobURL } = await import("@ffmpeg/util");
      const ffmpeg = new FFmpeg();
      await ffmpeg.load({
        coreURL: await toBlobURL(`${FFMPEG_CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
      });
      return ffmpeg;
    })();
  }
  return ffmpegPromise;
}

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

/** Reduce un video a MP4 chico (máx. 720px de ancho, H.264 CRF 30, audio 64kbps). */
export async function comprimirVideo(
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<Blob> {
  const { fetchFile } = await import("@ffmpeg/util");
  const ffmpeg = await obtenerFFmpeg();

  const extensionEntrada = file.name.split(".").pop() || "mp4";
  const nombreEntrada = `entrada.${extensionEntrada}`;
  const nombreSalida = "salida.mp4";

  const handleProgress = ({ progress }: { progress: number }) =>
    onProgress?.(Math.min(1, Math.max(0, progress)));
  if (onProgress) ffmpeg.on("progress", handleProgress);

  try {
    await ffmpeg.writeFile(nombreEntrada, await fetchFile(file));
    await ffmpeg.exec([
      "-i",
      nombreEntrada,
      "-vf",
      "scale='min(720,iw)':-2",
      "-c:v",
      "libx264",
      "-crf",
      "30",
      "-preset",
      "veryfast",
      "-c:a",
      "aac",
      "-b:a",
      "64k",
      "-movflags",
      "+faststart",
      nombreSalida,
    ]);

    const data = await ffmpeg.readFile(nombreSalida);
    return new Blob([new Uint8Array(data as Uint8Array)], { type: "video/mp4" });
  } finally {
    if (onProgress) ffmpeg.off("progress", handleProgress);
    await ffmpeg.deleteFile(nombreEntrada).catch(() => {});
    await ffmpeg.deleteFile(nombreSalida).catch(() => {});
  }
}
