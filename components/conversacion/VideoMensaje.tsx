"use client";

import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { urlFirmadaVideo } from "@/lib/conversaciones-datos";

/**
 * Video de técnica adjunto a un mensaje. No firma nada hasta que se toca "Ver
 * video": el link es de corta vida (5 min), se pide con la sesión de quien mira
 * (alumno dueño o su responsable; la RLS de Storage decide) y no se guarda: si
 * vence o falla, se vuelve a pedir al tocar de nuevo.
 */
export function VideoMensaje({ ruta }: { ruta: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function abrir() {
    const supabase = createClient();
    if (!supabase || cargando) return;
    setCargando(true);
    setError(null);
    try {
      const firmada = await urlFirmadaVideo(supabase, ruta);
      if (firmada) setUrl(firmada);
      else setError("El video ya no está disponible (se borran a los 15 días).");
    } catch {
      setError("No se pudo cargar el video. Probá de nuevo.");
    } finally {
      setCargando(false);
    }
  }

  if (url) {
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        autoPlay
        muted
        onError={() => {
          // El link venció o el archivo ya no está: se vuelve a pedir al tocar.
          setUrl(null);
          setError("No se pudo reproducir el video. Probá de nuevo.");
        }}
        className="mt-1.5 max-h-72 w-full rounded-lg bg-black"
      />
    );
  }

  return (
    <div className="mt-1.5 flex flex-col gap-1">
      <button
        type="button"
        onClick={abrir}
        disabled={cargando}
        className="flex w-fit items-center gap-1.5 rounded-full bg-blue/20 px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-60"
      >
        {cargando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
        Ver video
      </button>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
