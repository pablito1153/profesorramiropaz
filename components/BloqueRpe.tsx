"use client";

import { MessageSquare } from "lucide-react";
import { DESCRIPCION_RPE } from "@/lib/rpe";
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
      <div className="flex flex-col gap-3 rounded-lg bg-surface p-3.5">
        <div className="flex items-center gap-3">
          {/* El número va en su celeste de siempre; al lado, qué significa. Sin marcar, un recuadro vacío. */}
          {rpe === null ? (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border-2 border-dashed border-cyan-400/40 font-display text-3xl leading-none text-cyan-400/50">
              ?
            </span>
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-cyan-400 font-display text-3xl leading-none text-night shadow-[0_8px_20px_-8px_rgb(34_211_238_/_60%)]">
              {rpe}
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <label
              htmlFor={`rpe-${ejercicioId}`}
              className="text-[0.6875rem] font-bold uppercase tracking-wide text-muted"
            >
              {etiqueta}
            </label>
            <span className={`text-sm font-bold ${rpe === null ? "text-muted" : "text-ink"}`}>
              {rpe === null ? "Opcional · tocá la barra" : DESCRIPCION_RPE[rpe]}
            </span>
          </span>
          {rpe !== null && <CaraRpe valor={rpe} className="h-9 w-9 shrink-0" />}
        </div>
        {/* Sólo viaja si lo marcó: sin marcar, el servidor guarda null en vez de un 5 inventado. */}
        {rpe !== null && <input type="hidden" name={nombreCampoRpe ?? `rpe-${ejercicioId}`} value={rpe} />}
        <div className="flex flex-col gap-1 px-1">
          <SliderEsfuerzo id={`rpe-${ejercicioId}`} valor={rpe} onChange={onCambiarRpe} />
          <div aria-hidden="true" className="flex justify-between text-[0.625rem] font-bold text-muted">
            <span>1 · Muy fácil</span>
            <span>10 · Máximo</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2 px-1">
        <button
          type="button"
          onClick={onToggleComentario}
          className="flex w-fit items-center gap-1.5 rounded-full border border-blue-light/30 px-3 py-1.5 text-xs font-bold text-blue-light transition-colors hover:border-blue-light hover:bg-blue-light/10"
        >
          <MessageSquare className="h-3.5 w-3.5" />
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
          className="hover-field w-full rounded-lg bg-surface px-3 py-2.5 text-sm text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
        {/* Fichas rápidas: una a la vez, tocar de nuevo la quita. Solo viaja la elegida. */}
        <div role="group" aria-label="Cómo te fue con este ejercicio" className="flex flex-wrap gap-1.5">
          {FICHAS.map((f) => (
            <button
              key={f.valor}
              type="button"
              aria-pressed={ficha === f.valor}
              onClick={() => onCambiarFicha(alternarFicha(ficha, f.valor))}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                ficha === f.valor
                  ? "border-blue bg-blue text-ink"
                  : "border-surface-high bg-surface text-body hover:border-blue-light hover:text-ink"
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
