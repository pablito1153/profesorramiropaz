"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Pause, Play } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { urlFirmadaAudio } from "@/lib/conversaciones-datos";
import { formatearDuracionAudio } from "@/lib/grabar-audio";

/**
 * Audio adjunto a un mensaje, con un reproductor propio (el nativo no entra en
 * una burbuja de celular). Igual que el video, no firma nada hasta que se toca
 * play: el link es de corta vida y se pide con la sesión de quien escucha.
 *
 * La duración sale de la base y no del archivo: los webm de Chrome no la traen
 * en la cabecera y el navegador diría "Infinity".
 */
export function AudioMensaje({
  ruta,
  segundos,
  propio,
}: {
  /** Null mientras se manda (el optimista): se ve la duración, sin play. */
  ruta: string | null;
  segundos: number | null;
  propio: boolean;
}) {
  const reproductor = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [sonando, setSonando] = useState(false);
  const [posicion, setPosicion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const total = segundos ?? 0;

  // Apenas llega el link, arranca: el toque que lo pidió era un "play".
  useEffect(() => {
    if (!url) return;
    reproductor.current?.play().catch(() => {});
  }, [url]);

  async function alternar() {
    const el = reproductor.current;
    if (url && el) {
      if (el.paused) await el.play().catch(() => setError("No se pudo reproducir el audio."));
      else el.pause();
      return;
    }
    if (!ruta || cargando) return;
    const supabase = createClient();
    if (!supabase) return;
    setCargando(true);
    setError(null);
    try {
      const firmada = await urlFirmadaAudio(supabase, ruta);
      if (firmada) setUrl(firmada);
      else setError("El audio ya no está disponible (se borran a los 15 días).");
    } catch {
      setError("No se pudo cargar el audio. Probá de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  const avance = total > 0 ? Math.min(1, posicion / total) : 0;

  return (
    <div className="mt-0.5 flex flex-col gap-1">
      <div className="flex w-56 max-w-full items-center gap-2.5">
        <button
          type="button"
          onClick={alternar}
          disabled={cargando || (!ruta && !url)}
          aria-label={sonando ? "Pausar audio" : "Escuchar audio"}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 disabled:opacity-60 ${
            propio ? "bg-blue-light text-night" : "bg-blue text-ink"
          }`}
        >
          {cargando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : sonando ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          )}
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div
            role="progressbar"
            aria-label="Avance del audio"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, Math.round(total))}
            aria-valuenow={Math.round(posicion)}
            className="h-1.5 w-full overflow-hidden rounded-full bg-night/40"
          >
            <div
              className="h-full rounded-full bg-blue-light transition-[width] duration-200 ease-linear"
              style={{ width: `${avance * 100}%` }}
            />
          </div>
          <span className="flex items-center gap-1 text-[0.65rem] tabular-nums text-muted">
            <Mic className="h-3 w-3" />
            {sonando || posicion > 0 ? formatearDuracionAudio(posicion) : formatearDuracionAudio(total)}
          </span>
        </div>
      </div>
      {url && (
        <audio
          ref={reproductor}
          src={url}
          preload="auto"
          onPlay={() => setSonando(true)}
          onPause={() => setSonando(false)}
          onTimeUpdate={(e) => setPosicion(e.currentTarget.currentTime)}
          onEnded={() => {
            setSonando(false);
            setPosicion(0);
          }}
          onError={() => {
            // El link venció o el archivo ya no está: se vuelve a pedir al tocar.
            setSonando(false);
            setUrl(null);
            setError("No se pudo reproducir el audio. Probá de nuevo.");
          }}
          className="hidden"
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
