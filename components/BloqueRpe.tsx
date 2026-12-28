"use client";

import { MessageSquare } from "lucide-react";
import { CARA_RPE, DESCRIPCION_RPE } from "@/lib/rpe";
import { CaraRpe } from "@/components/CaraRpe";
import { SliderEsfuerzo } from "@/components/SliderEsfuerzo";
import { FICHAS, alternarFicha, type Ficha } from "@/lib/fichas";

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
  ficha,
  onCambiarFicha,
  nombreCampoRpe,
  nombreCampoComentario,
  nombreCampoFicha,
}: {
  ejercicioId: string;
  etiqueta?: string;
  /** null = todavía no lo marcó: no se manda nada (antes arrancaba en 5 y se guardaba igual, ver lib/progreso.ts). */
  rpe: number | null;
  comentario: string;
  comentarioAbierto: boolean;
  onCambiarRpe: (valor: number) => void;
  onCambiarComentario: (valor: string) => void;
  onToggleComentario: () => void;
  /** Ficha rápida elegida (una a la vez); null = ninguna. */
  ficha: Ficha | null;
  onCambiarFicha: (ficha: Ficha | null) => void;
  /** Nombres de los campos en el FormData; por defecto los de un ejercicio (`rpe-<id>`, `comentario-<id>`). Un bloque AMRAP/EMOM usa los suyos. */
  nombreCampoRpe?: string;
  nombreCampoComentario?: string;
  nombreCampoFicha?: string;
}) {
  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
        <div className="flex items-center gap-3">
          {/* El número, del color de su nivel; al lado, qué significa. */}
          {rpe !== null && (
            <span style={{ color: CARA_RPE[rpe].color }} className="min-w-11 shrink-0 text-center font-display text-5xl leading-none tabular-nums">
              {rpe}
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <label
              htmlFor={`rpe-${ejercicioId}`}
              className={rpe === null ? "text-lg font-bold leading-tight text-ink" : "text-sm text-muted"}
            >
              {etiqueta}
            </label>
            <span className={rpe === null ? "text-sm text-muted" : "text-lg font-bold leading-tight text-ink"}>
              {rpe === null ? "Opcional: tocá la escala" : DESCRIPCION_RPE[rpe]}
            </span>
          </span>
          {rpe !== null && <CaraRpe plana valor={rpe} className="h-10 w-10 shrink-0" />}
        </div>
        {/* Sólo viaja si lo marcó: sin marcar, el servidor guarda null en vez de un 5 inventado. */}
        {rpe !== null && <input type="hidden" name={nombreCampoRpe ?? `rpe-${ejercicioId}`} value={rpe} />}
        <div className="flex flex-col gap-1 px-1">
          <SliderEsfuerzo id={`rpe-${ejercicioId}`} valor={rpe} onChange={onCambiarRpe} />
          <div aria-hidden="true" className="flex justify-between text-sm text-muted">
            <span>Muy fácil</span>
            <span>Máximo</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onToggleComentario}
          className="flex min-h-11 w-fit items-center gap-2 text-base font-semibold text-ink underline decoration-ink/30 underline-offset-4 outline-none transition-colors hover:decoration-ink focus-visible:ring-2 focus-visible:ring-ink"
        >
          <MessageSquare className="h-4 w-4 text-muted" />
          {comentarioAbierto ? "Ocultar comentario" : comentario ? "Editar comentario" : "Dejar comentario"}
        </button>
        {/* Se mantiene montado (solo oculto) aunque esté colapsado: así el
            valor viaja igual en el FormData y no se pierde un comentario
            cargado antes solo por haber cerrado el acordeón. */}
        <textarea
          name={nombreCampoComentario ?? `comentario-${ejercicioId}`}
          value={comentario}
          onChange={(e) => onCambiarComentario(e.target.value)}
          placeholder="¿Te costó particularmente? ¿Algún dolor o incomodidad?"
          rows={2}
          hidden={!comentarioAbierto}
          className="w-full rounded-xl border border-ink/15 bg-surface px-4 py-3 text-base text-ink outline-none transition-colors placeholder:text-muted focus:border-ink"
        />
        {/* Fichas rápidas: una a la vez, tocar de nuevo la quita. Solo viaja la elegida. */}
        <div role="group" aria-label="Cómo te fue con este ejercicio" className="flex flex-wrap gap-2">
          {FICHAS.map((f) => (
            <button
              key={f.valor}
              type="button"
              aria-pressed={ficha === f.valor}
              onClick={() => onCambiarFicha(alternarFicha(ficha, f.valor))}
              className={`min-h-11 rounded-[10px] border px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink ${
                ficha === f.valor
                  ? "border-ink bg-ink text-night"
                  : "border-ink/15 text-body hover:border-ink/40 hover:text-ink"
              }`}
            >
              {f.etiqueta}
            </button>
          ))}
        </div>
        {ficha && <input type="hidden" name={nombreCampoFicha ?? `ficha-${ejercicioId}`} value={ficha} />}
      </div>
    </>
  );
}
