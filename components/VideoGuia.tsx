"use client";

import { useState } from "react";
import { PlayCircle } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";

const TONOS = {
  rojo: {
    boton:
      "border-blue-light/30 bg-blue/20 hover:border-blue-light/60 hover:bg-blue/30 focus-visible:ring-blue-light",
    icono: "text-blue-light",
    eyebrow: "text-blue-light",
  },
  verde: {
    boton:
      "border-verde-light/30 bg-verde/20 hover:border-verde-light/60 hover:bg-verde/30 focus-visible:ring-verde-light",
    icono: "text-verde-light",
    eyebrow: "text-verde-light",
  },
} as const;

/**
 * Video corto y vertical de una sección, en una hoja inferior. Está en YouTube
 * y se ve con el mismo reproductor que los videos de los ejercicios
 * (youtube-nocookie, sin sugerencias de otros canales). El iframe se monta
 * recién al abrir la hoja: entrar a la sección no descarga nada de YouTube.
 */
export function VideoGuia({
  idVideo,
  titulo,
  tono,
}: {
  idVideo: string;
  /** Ej. "Cómo funciona Nutrición": es el título de la hoja y del reproductor. */
  titulo: string;
  tono: keyof typeof TONOS;
}) {
  const [abierto, setAbierto] = useState(false);
  const colores = TONOS[tono];

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={`flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 ${colores.boton}`}
      >
        <PlayCircle className={`h-4 w-4 ${colores.icono}`} />
        ¿Cómo funciona?
      </button>

      <HojaInferior abierto={abierto} etiqueta={titulo} onCerrar={() => setAbierto(false)}>
        <div className="flex flex-col items-center gap-4">
          <div className="self-stretch pr-10">
            <p className={`text-xs font-bold uppercase tracking-[0.08em] ${colores.eyebrow}`}>Guía rápida</p>
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">{titulo}</h2>
          </div>
          {abierto && (
            // Vertical 9:16, con el alto limitado para que entre entero en la hoja también en celulares chicos.
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${idVideo}?autoplay=1&rel=0&playsinline=1`}
              title={`Video: ${titulo}`}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="aspect-[9/16] h-[min(65vh,34rem)] max-w-full rounded-lg bg-night"
            />
          )}
        </div>
      </HojaInferior>
    </>
  );
}
