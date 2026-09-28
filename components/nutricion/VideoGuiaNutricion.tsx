"use client";

import { useState } from "react";
import { PlayCircle } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";

/**
 * Video corto (20 s, vertical) que explica para qué sirve Nutrición. Está en
 * YouTube como "no listado" para no gastar transferencia de Vercel, y se ve
 * con el mismo reproductor que los videos de los ejercicios
 * (youtube-nocookie, sin sugerencias de otros canales). El iframe se monta
 * recién al abrir la hoja: entrar a Nutrición no descarga nada de YouTube.
 */
const ID_VIDEO = "EzW5lpslt38";

export function VideoGuiaNutricion() {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex w-fit items-center gap-2 rounded-full border border-verde-light/30 bg-verde/20 px-4 py-2 text-sm font-bold text-ink transition-colors hover:border-verde-light/60 hover:bg-verde/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <PlayCircle className="h-4 w-4 text-verde-light" />
        ¿Cómo funciona?
        <span className="font-medium text-muted">· 20 s</span>
      </button>

      <HojaInferior abierto={abierto} etiqueta="Cómo funciona Nutrición" onCerrar={() => setAbierto(false)}>
        <div className="flex flex-col items-center gap-4">
          <div className="self-stretch pr-10">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Guía rápida</p>
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Cómo funciona Nutrición</h2>
          </div>
          {abierto && (
            // Vertical 9:16, con el alto limitado para que entre entero en la hoja también en celulares chicos.
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${ID_VIDEO}?autoplay=1&rel=0&playsinline=1`}
              title="Video: cómo funciona Nutrición"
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
