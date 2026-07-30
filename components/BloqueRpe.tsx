"use client";

import { MessageSquare } from "lucide-react";
import { DESCRIPCION_RPE } from "@/lib/rpe";
import { CaraRpe } from "@/components/CaraRpe";
import { SliderEsfuerzo } from "@/components/SliderEsfuerzo";

/**
 * Esfuerzo percibido (1-10) y comentario de UN ejercicio, con sus inputs
 * listos para viajar en el FormData de la sesión. Lo comparten la tarjeta
 * suelta y la tarjeta de grupo alternado: el nombre del ejercicio solo
 * aparece en `etiqueta`, porque en la tarjeta suelta ya está arriba y en el
 * grupo hay uno de estos por ejercicio y hay que distinguirlos.
 */
export function BloqueRpe({
  ejercicioId,
  etiqueta = "Esfuerzo percibido",
  rpe,
  comentario,
  comentarioAbierto,
  onCambiarRpe,
  onCambiarComentario,
  onToggleComentario,
}: {
  ejercicioId: string;
  etiqueta?: string;
  rpe: number;
  comentario: string;
  comentarioAbierto: boolean;
  onCambiarRpe: (valor: number) => void;
  onCambiarComentario: (valor: string) => void;
  onToggleComentario: () => void;
}) {
  return (
    <>
      <div className="flex flex-col gap-3 px-1">
        <label
          htmlFor={`rpe-${ejercicioId}`}
          className="text-center text-xs font-bold uppercase tracking-wide text-muted"
        >
          {etiqueta}
        </label>
        <input type="hidden" name={`rpe-${ejercicioId}`} value={rpe} />
        <SliderEsfuerzo id={`rpe-${ejercicioId}`} valor={rpe} onChange={onCambiarRpe} />
        <div className="grid grid-cols-3 items-center">
          <span className="w-fit rounded-md bg-cyan-400 px-3 py-1 text-2xl font-extrabold text-night">{rpe}</span>
          <span className="text-center text-sm text-muted">{DESCRIPCION_RPE[rpe]}</span>
          <CaraRpe valor={rpe} className="h-9 w-9 shrink-0 justify-self-end" />
        </div>
      </div>

      <div className="flex flex-col gap-2 px-1">
        <button
          type="button"
          onClick={onToggleComentario}
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:text-ink"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          {comentarioAbierto ? "Ocultar comentario" : comentario ? "Editar comentario" : "Dejar comentario"}
        </button>
        {/* Se mantiene montado (solo oculto) aunque esté colapsado: así el
            valor viaja igual en el FormData y no se pierde un comentario
            cargado antes solo por haber cerrado el acordeón. */}
        <textarea
          name={`comentario-${ejercicioId}`}
          value={comentario}
          onChange={(e) => onCambiarComentario(e.target.value)}
          placeholder="¿Te costó particularmente? ¿Algún dolor o incomodidad?"
          rows={2}
          hidden={!comentarioAbierto}
          className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
        />
      </div>
    </>
  );
}
