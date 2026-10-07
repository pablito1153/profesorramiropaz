"use client";

import { useEffect, useRef, useState } from "react";
import { Film, Loader2, X } from "lucide-react";
import {
  DURACION_MAXIMA_SEGUNDOS,
  ErrorVideo,
  comprimirVideo,
  mensajeErrorVideo,
  motorDeCompresionDisponible,
} from "@/lib/comprimir-video";

/**
 * Botón "Adjuntar video" del alumno: elige o graba un video, lo achica en el
 * celular (480p, sin audio, hasta 20 s) y avisa al padre con el mp4 listo. No
 * sube nada: la subida ocurre al enviar el mensaje. Si el navegador no puede
 * achicar, lo explica y no abre el selector.
 */
export function AdjuntarVideo({
  video,
  alCambiar,
  deshabilitado,
}: {
  video: Blob | null;
  alCambiar: (video: Blob | null) => void;
  deshabilitado?: boolean;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const control = useRef<AbortController | null>(null);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);

  // Vista previa del video ya comprimido.
  useEffect(() => {
    if (!video) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- la URL de la vista previa sigue al video
      setVistaPrevia(null);
      return;
    }
    const url = URL.createObjectURL(video);
    setVistaPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [video]);

  // Si se cierra el hilo a mitad de la compresión, se corta.
  useEffect(() => () => control.current?.abort(), []);

  function abrirSelector() {
    setError(null);
    if (!motorDeCompresionDisponible()) {
      setError(mensajeErrorVideo("sin_soporte"));
      return;
    }
    entrada.current?.click();
  }

  async function alElegir(evento: React.ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo) return;
    setError(null);
    setProgreso(0);
    control.current = new AbortController();
    try {
      const comprimido = await comprimirVideo(archivo, {
        alAvanzar: setProgreso,
        senal: control.current.signal,
      });
      alCambiar(comprimido);
    } catch (e) {
      if (e instanceof ErrorVideo && e.motivo === "cancelado") return;
      setError(e instanceof ErrorVideo ? e.message : mensajeErrorVideo("ilegible"));
      alCambiar(null);
    } finally {
      setProgreso(null);
    }
  }

  if (progreso !== null) {
    return (
      <div className="flex items-center gap-2 rounded-md bg-surface-high px-3 py-2 text-xs text-body">
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        <span className="min-w-0 flex-1">Preparando el video… {Math.round(progreso * 100)}%</span>
        <button
          type="button"
          onClick={() => control.current?.abort()}
          className="shrink-0 font-bold text-blue-light hover:underline"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <input
        ref={entrada}
        type="file"
        accept="video/*"
        onChange={alElegir}
        className="hidden"
        aria-hidden
        tabIndex={-1}
      />
      {video && vistaPrevia ? (
        <div className="flex flex-col gap-1.5 rounded-md bg-surface-high p-2">
          <video src={vistaPrevia} controls playsInline muted preload="metadata" className="max-h-56 w-full rounded bg-black" />
          <div className="flex items-center justify-between text-xs text-muted">
            <span>Video listo ({(video.size / 1_000_000).toFixed(1).replace(".", ",")} MB)</span>
            <button
              type="button"
              onClick={() => alCambiar(null)}
              disabled={deshabilitado}
              className="flex items-center gap-1 font-bold text-blue-light hover:underline disabled:opacity-50"
            >
              Sacar <X className="h-3 w-3" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={abrirSelector}
          disabled={deshabilitado}
          className="flex w-fit items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-50"
        >
          <Film className="h-3.5 w-3.5" />
          Adjuntar video
          <span className="font-normal text-muted">(hasta {DURACION_MAXIMA_SEGUNDOS} s)</span>
        </button>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
