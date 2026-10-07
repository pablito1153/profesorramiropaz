/**
 * Videos de técnica del alumno (parte E del spec 2026-10-07): se comprimen EN
 * EL CELULAR antes de subir, para no gastar storage. 480p, ~700 kbps, sin
 * audio, 20 s como máximo (si dura más se avisa, sin recortar) y tope duro de
 * 6 MB (el mismo del bucket `conversacion-videos`).
 *
 * Arriba están las reglas puras (con tests); abajo, la compresión real, que
 * solo corre en el navegador: WebCodecs (`VideoEncoder`) + `mp4-muxer`, y si
 * no hay WebCodecs, `MediaRecorder` sobre un canvas (más lento: va en tiempo
 * real). Si ninguno sirve, o la salida no es mp4, se rechaza con un mensaje
 * claro en vez de subir otro formato.
 */

export const BUCKET_VIDEOS = "conversacion-videos";
/** Mismo tope que `file_size_limit` del bucket. */
export const TAMANO_MAXIMO_BYTES = 6 * 1024 * 1024;
export const DURACION_MAXIMA_SEGUNDOS = 20;
/** Margen para duraciones que el contenedor redondea hacia arriba (20,02 s). */
const TOLERANCIA_DURACION = 0.5;
export const BITRATE_VIDEO = 700_000;
export const FPS_VIDEO = 24;
/** Cuántos videos vigentes puede tener un alumno (lo valida la base). */
export const MAXIMO_VIDEOS_VIGENTES = 3;
const LADO_MAYOR = 854;
const LADO_MENOR = 480;

export type MotivoErrorVideo =
  | "duracion"
  | "tamano"
  | "formato"
  | "ilegible"
  | "sin_soporte"
  | "red"
  | "cuota"
  | "cancelado";

const TEXTOS_ERROR: Record<MotivoErrorVideo, string> = {
  duracion: `El video dura más de ${DURACION_MAXIMA_SEGUNDOS} segundos. Grabá uno más corto, solo con una o dos repeticiones.`,
  tamano: "El video quedó demasiado pesado para subirlo. Probá con uno más corto.",
  formato: "Este celular no pudo preparar el video en el formato que necesitamos (mp4). Probá desde otro navegador.",
  ilegible: "No pudimos leer ese video. Probá con otro o grabalo de nuevo.",
  sin_soporte: "Este navegador no puede achicar videos, así que por ahora no se puede adjuntar uno desde acá. Contale al profe en un mensaje.",
  red: "No se pudo subir el video. Revisá tu conexión y probá de nuevo.",
  cuota: `Ya tenés ${MAXIMO_VIDEOS_VIGENTES} videos enviados que el profe todavía puede ver. Se borran solos a los 15 días.`,
  cancelado: "Se canceló la preparación del video.",
};

export function mensajeErrorVideo(motivo: MotivoErrorVideo): string {
  return TEXTOS_ERROR[motivo];
}

/** Error de la compresión o de la subida, con el motivo para mostrarlo. */
export class ErrorVideo extends Error {
  readonly motivo: MotivoErrorVideo;
  constructor(motivo: MotivoErrorVideo) {
    super(mensajeErrorVideo(motivo));
    this.name = "ErrorVideo";
    this.motivo = motivo;
  }
}

export type ParametrosCompresion =
  | { ok: true; ancho: number; alto: number; bitrate: number; fps: number }
  | { ok: false; motivo: "duracion" | "ilegible"; mensaje: string };

/** Medidas de salida (lado mayor 854, menor 480, sin agrandar, pares), bitrate y rechazo por duración. */
export function calcularParametrosCompresion(entrada: {
  ancho: number;
  alto: number;
  duracionSegundos: number;
}): ParametrosCompresion {
  const { ancho, alto, duracionSegundos } = entrada;
  const valido = (n: number) => Number.isFinite(n) && n > 0;
  if (!valido(ancho) || !valido(alto) || !valido(duracionSegundos)) {
    return { ok: false, motivo: "ilegible", mensaje: mensajeErrorVideo("ilegible") };
  }
  if (duracionSegundos > DURACION_MAXIMA_SEGUNDOS + TOLERANCIA_DURACION) {
    return { ok: false, motivo: "duracion", mensaje: mensajeErrorVideo("duracion") };
  }
  const horizontal = ancho >= alto;
  const maxAncho = horizontal ? LADO_MAYOR : LADO_MENOR;
  const maxAlto = horizontal ? LADO_MENOR : LADO_MAYOR;
  const escala = Math.min(1, maxAncho / ancho, maxAlto / alto);
  const par = (n: number) => Math.max(2, Math.round((n * escala) / 2) * 2);
  return { ok: true, ancho: par(ancho), alto: par(alto), bitrate: BITRATE_VIDEO, fps: FPS_VIDEO };
}

export type ResultadoValidacion =
  | { ok: true }
  | { ok: false; motivo: "tamano" | "formato" | "ilegible"; mensaje: string };

/** Lo último que se mira antes de subir: tipo mp4, no vacío y dentro del tope. */
export function validarVideoComprimido(video: { bytes: number; tipo: string }): ResultadoValidacion {
  if (!Number.isFinite(video.bytes) || video.bytes <= 0) {
    return { ok: false, motivo: "ilegible", mensaje: mensajeErrorVideo("ilegible") };
  }
  if (video.tipo.split(";")[0].trim().toLowerCase() !== "video/mp4") {
    return { ok: false, motivo: "formato", mensaje: mensajeErrorVideo("formato") };
  }
  if (video.bytes > TAMANO_MAXIMO_BYTES) {
    return { ok: false, motivo: "tamano", mensaje: mensajeErrorVideo("tamano") };
  }
  return { ok: true };
}

/** Ruta en el bucket: la carpeta es el id del alumno (lo exige la policy y la función de envío). */
export function rutaVideo(alumnoId: string, uuid: string): string {
  return `${alumnoId}/${uuid}.mp4`;
}

// ---------------------------------------------------------------------------
// Compresión en el navegador (no se puede probar con vitest: ver el informe).
// ---------------------------------------------------------------------------

export type MotorCompresion = "webcodecs" | "mediarecorder";

/** Qué puede usar este navegador para comprimir, o null si ninguno. No garantiza que el códec exacto ande. */
export function motorDeCompresionDisponible(): MotorCompresion | null {
  if (typeof window === "undefined") return null;
  if (typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined") return "webcodecs";
  if (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function" &&
    MediaRecorder.isTypeSupported("video/mp4")
  ) {
    return "mediarecorder";
  }
  return null;
}

type OpcionesCompresion = {
  /** 0 a 1. */
  alAvanzar?: (progreso: number) => void;
  senal?: AbortSignal;
};

function revisarCancelado(senal?: AbortSignal) {
  if (senal?.aborted) throw new ErrorVideo("cancelado");
}

type VideoCargado = { video: HTMLVideoElement; liberar: () => void };

function cargarVideo(archivo: File | Blob): Promise<VideoCargado> {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const liberar = () => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };
    video.onloadedmetadata = () => resolver({ video, liberar });
    video.onerror = () => {
      liberar();
      rechazar(new ErrorVideo("ilegible"));
    };
    video.src = url;
  });
}

function irA(video: HTMLVideoElement, segundos: number): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const listo = () => {
      video.removeEventListener("seeked", listo);
      video.removeEventListener("error", fallo);
      resolver();
    };
    const fallo = () => {
      video.removeEventListener("seeked", listo);
      video.removeEventListener("error", fallo);
      rechazar(new ErrorVideo("ilegible"));
    };
    video.addEventListener("seeked", listo);
    video.addEventListener("error", fallo);
    video.currentTime = segundos;
  });
}

/** Con WebCodecs: se recorre el video cuadro a cuadro, se dibuja achicado y se codifica a H.264 dentro de un mp4. */
async function comprimirConWebCodecs(
  video: HTMLVideoElement,
  p: Extract<ParametrosCompresion, { ok: true }>,
  opciones: OpcionesCompresion,
): Promise<Blob> {
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
  const config: VideoEncoderConfig = {
    codec: "avc1.42001f", // H.264 baseline: lo entienden todos los celulares
    width: p.ancho,
    height: p.alto,
    bitrate: p.bitrate,
    framerate: p.fps,
  };
  const soporte = await VideoEncoder.isConfigSupported(config).catch(() => null);
  if (!soporte?.supported) throw new ErrorVideo("sin_soporte");

  const destino = new ArrayBufferTarget();
  const muxer = new Muxer({
    target: destino,
    video: { codec: "avc", width: p.ancho, height: p.alto },
    fastStart: "in-memory",
  });
  let falloEncoder: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      falloEncoder = e;
    },
  });
  encoder.configure(config);

  const canvas = document.createElement("canvas");
  canvas.width = p.ancho;
  canvas.height = p.alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ErrorVideo("sin_soporte");

  const total = Math.max(1, Math.round(video.duration * p.fps));
  try {
    for (let i = 0; i < total; i++) {
      revisarCancelado(opciones.senal);
      if (falloEncoder) throw new ErrorVideo("formato");
      await irA(video, Math.min(i / p.fps, Math.max(0, video.duration - 0.001)));
      ctx.drawImage(video, 0, 0, p.ancho, p.alto);
      const cuadro = new VideoFrame(canvas, { timestamp: Math.round((i / p.fps) * 1_000_000) });
      encoder.encode(cuadro, { keyFrame: i % (p.fps * 2) === 0 });
      cuadro.close();
      // Sin esperar a que el codec se desahogue, el celular se queda sin memoria.
      while (encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 10));
      opciones.alAvanzar?.((i + 1) / total);
    }
    await encoder.flush();
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
  if (falloEncoder) throw new ErrorVideo("formato");
  muxer.finalize();
  return new Blob([destino.buffer], { type: "video/mp4" });
}

/** Sin WebCodecs: se reproduce el video sobre un canvas y se graba con MediaRecorder (en tiempo real). Solo vale si sale mp4. */
async function comprimirConMediaRecorder(
  video: HTMLVideoElement,
  p: Extract<ParametrosCompresion, { ok: true }>,
  opciones: OpcionesCompresion,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = p.ancho;
  canvas.height = p.alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ErrorVideo("sin_soporte");
  const mimeType = ["video/mp4;codecs=avc1", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
  if (!mimeType) throw new ErrorVideo("formato");

  const flujo = canvas.captureStream(p.fps);
  const grabador = new MediaRecorder(flujo, { mimeType, videoBitsPerSecond: p.bitrate });
  const partes: Blob[] = [];
  grabador.ondataavailable = (e) => {
    if (e.data.size > 0) partes.push(e.data);
  };
  const terminado = new Promise<void>((resolver) => {
    grabador.onstop = () => resolver();
  });

  let dibujando = true;
  const pintar = () => {
    if (!dibujando) return;
    ctx.drawImage(video, 0, 0, p.ancho, p.alto);
    opciones.alAvanzar?.(Math.min(1, video.currentTime / video.duration));
    requestAnimationFrame(pintar);
  };

  try {
    grabador.start(1000);
    await video.play();
    pintar();
    await new Promise<void>((resolver, rechazar) => {
      video.onended = () => resolver();
      video.onerror = () => rechazar(new ErrorVideo("ilegible"));
      const vigilar = setInterval(() => {
        if (opciones.senal?.aborted) {
          clearInterval(vigilar);
          rechazar(new ErrorVideo("cancelado"));
        }
        if (video.ended) clearInterval(vigilar);
      }, 200);
    });
  } finally {
    dibujando = false;
    video.pause();
    if (grabador.state !== "inactive") grabador.stop();
    flujo.getTracks().forEach((t) => t.stop());
  }
  await terminado;
  return new Blob(partes, { type: grabador.mimeType || mimeType });
}

/**
 * Comprime un video elegido por el alumno y devuelve un mp4 listo para subir.
 * Tira `ErrorVideo` (con el motivo) si dura de más, si el navegador no puede, si
 * la salida no es mp4 o si pasa el tope de tamaño. Nunca devuelve otro formato.
 */
export async function comprimirVideo(archivo: File | Blob, opciones: OpcionesCompresion = {}): Promise<Blob> {
  const motor = motorDeCompresionDisponible();
  if (!motor) throw new ErrorVideo("sin_soporte");
  const { video, liberar } = await cargarVideo(archivo);
  try {
    const p = calcularParametrosCompresion({
      ancho: video.videoWidth,
      alto: video.videoHeight,
      duracionSegundos: video.duration,
    });
    if (!p.ok) throw new ErrorVideo(p.motivo);
    revisarCancelado(opciones.senal);

    let salida: Blob;
    try {
      salida = motor === "webcodecs" ? await comprimirConWebCodecs(video, p, opciones) : await comprimirConMediaRecorder(video, p, opciones);
    } catch (error) {
      if (error instanceof ErrorVideo) {
        // WebCodecs sin el códec: se prueba la otra vía antes de rendirse.
        if (motor === "webcodecs" && error.motivo === "sin_soporte" && motorMediaRecorderDisponible()) {
          await irA(video, 0).catch(() => {});
          salida = await comprimirConMediaRecorder(video, p, opciones);
        } else {
          throw error;
        }
      } else {
        throw new ErrorVideo("ilegible");
      }
    }

    const valido = validarVideoComprimido({ bytes: salida.size, tipo: salida.type });
    if (!valido.ok) throw new ErrorVideo(valido.motivo);
    // El tipo exacto que acepta el bucket (sin parámetros de códec).
    return salida.type === "video/mp4" ? salida : new Blob([salida], { type: "video/mp4" });
  } finally {
    liberar();
  }
}

function motorMediaRecorderDisponible(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function" &&
    MediaRecorder.isTypeSupported("video/mp4")
  );
}
