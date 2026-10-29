/**
 * Audios de la conversación (pedido del profe, 2026-10-28): se graban en el
 * navegador con `MediaRecorder`, hasta 1 minuto, a ~32 kbps (un minuto pesa
 * unos 250 KB). Los dos lados pueden mandar. El archivo vive 15 días, igual
 * que los videos (migración 20261029130000_audios_conversacion.sql).
 *
 * Lo de acá es puro (con tests); la grabación real está en
 * `components/conversacion/useGrabadora.ts`.
 */

export const BUCKET_AUDIOS = "conversacion-audios";
/** Mismo tope que `file_size_limit` del bucket. */
export const TAMANO_MAXIMO_AUDIO_BYTES = 1024 * 1024;
export const DURACION_MAXIMA_AUDIO_SEGUNDOS = 60;
export const BITRATE_AUDIO = 32_000;

export type ExtensionAudio = "m4a" | "webm" | "ogg";

export type FormatoAudio = {
  /** Lo que se le pide a `MediaRecorder`. */
  mime: string;
  /** El content-type del archivo (sin codecs): lo que acepta el bucket. */
  tipo: "audio/mp4" | "audio/webm" | "audio/ogg";
  extension: ExtensionAudio;
};

/**
 * En orden de preferencia: mp4/AAC suena en todos lados (iPhone incluido), así
 * que va primero aunque Chrome viejo no lo grabe; después webm/opus (Android,
 * Chrome, Firefox) y ogg (Firefox viejo).
 */
export const FORMATOS_AUDIO: readonly FormatoAudio[] = [
  { mime: "audio/mp4;codecs=mp4a.40.2", tipo: "audio/mp4", extension: "m4a" },
  { mime: "audio/mp4", tipo: "audio/mp4", extension: "m4a" },
  { mime: "audio/webm;codecs=opus", tipo: "audio/webm", extension: "webm" },
  { mime: "audio/webm", tipo: "audio/webm", extension: "webm" },
  { mime: "audio/ogg;codecs=opus", tipo: "audio/ogg", extension: "ogg" },
];

/** El primer formato que el navegador sabe grabar, o null. */
export function elegirFormatoAudio(soporta: (mime: string) => boolean): FormatoAudio | null {
  return FORMATOS_AUDIO.find((f) => soporta(f.mime)) ?? null;
}

/** Todos los audios van a la carpeta del alumno, los mande quien los mande (lo exige la policy del bucket). */
export function rutaAudio(alumnoId: string, uuid: string, extension: ExtensionAudio): string {
  return `${alumnoId}/${uuid}.${extension}`;
}

/** Duración que se guarda: segundos enteros, redondeando hacia arriba, entre 1 y el máximo. */
export function segundosDeGrabacion(milisegundos: number): number {
  if (!Number.isFinite(milisegundos) || milisegundos <= 0) return 1;
  return Math.min(DURACION_MAXIMA_AUDIO_SEGUNDOS, Math.max(1, Math.ceil(milisegundos / 1000)));
}

/** Menos de esto es un toque sin querer: no se manda. */
export const MILISEGUNDOS_MINIMOS_AUDIO = 700;

/** "0:07", "1:00". */
export function formatearDuracionAudio(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Un audio ya grabado, listo para subir. */
export type AudioGrabado = { blob: Blob; segundos: number; formato: FormatoAudio };

export type MotivoErrorAudio = "permiso" | "sin_soporte" | "corto" | "tamano" | "red" | "cuota";

const TEXTOS_ERROR: Record<MotivoErrorAudio, string> = {
  permiso: "Para grabar un audio, dale permiso al micrófono en el navegador.",
  sin_soporte: "Este navegador no puede grabar audios. Probá desde otro (Chrome o Safari actualizados).",
  corto: "Mantené la grabación un poco más: el audio quedó demasiado corto.",
  tamano: "El audio quedó demasiado pesado para subirlo. Probá con uno más corto.",
  red: "No se pudo subir el audio. Revisá la conexión y probá de nuevo.",
  cuota: "Hay demasiados audios sin enviar. Probá de nuevo en un rato.",
};

export function mensajeErrorAudio(motivo: MotivoErrorAudio): string {
  return TEXTOS_ERROR[motivo];
}

export class ErrorAudio extends Error {
  readonly motivo: MotivoErrorAudio;
  constructor(motivo: MotivoErrorAudio) {
    super(mensajeErrorAudio(motivo));
    this.name = "ErrorAudio";
    this.motivo = motivo;
  }
}
