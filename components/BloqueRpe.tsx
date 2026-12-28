"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { DESCRIPCION_RPE } from "@/lib/rpe";
import { CaraRpe } from "@/components/CaraRpe";
import { SliderEsfuerzo } from "@/components/SliderEsfuerzo";
import { FICHAS, alternarFicha, etiquetaFicha, type Ficha } from "@/lib/fichas";

/**
 * Cómo le fue con UN ejercicio (o bloque AMRAP/EMOM): esfuerzo percibido (1-10),
 * ficha rápida y comentario. Todo opcional y plegado, para no competir con el
 * registro; se abre solo cuando el ejercicio queda hecho, que es cuando se puede
 * contestar. Plegado se OCULTA, no se desmonta: el comentario viaja en el
 * FormData de la sesión.
 */
export function BloqueRpe({
  ejercicioId,
  titulo,
  hecho,
  rpe,
  comentario,
  onCambiarRpe,
  onCambiarComentario,
  ficha,
  onCambiarFicha,
  nombreCampoRpe,
  nombreCampoComentario,
  nombreCampoFicha,
}: {
  ejercicioId: string;
  /** En una biserie van varios seguidos: cada uno con el nombre de su ejercicio. */
  titulo?: string;
  /** El ejercicio ya está hecho: arranca desplegado. */
  hecho: boolean;
  /** null = todavía no lo marcó: no se manda nada (antes arrancaba en 5 y se guardaba igual, ver lib/progreso.ts). */
  rpe: number | null;
  comentario: string;
  onCambiarRpe: (valor: number) => void;
  onCambiarComentario: (valor: string) => void;
  /** Ficha rápida elegida (una a la vez); null = ninguna. */
  ficha: Ficha | null;
  onCambiarFicha: (ficha: Ficha | null) => void;
  /** Nombres de los campos en el FormData; por defecto los de un ejercicio (`rpe-<id>`, `comentario-<id>`). Un bloque AMRAP/EMOM usa los suyos. */
  nombreCampoRpe?: string;
  nombreCampoComentario?: string;
  nombreCampoFicha?: string;
}) {
  // null = manda el estado del ejercicio; si lo toca, manda lo que eligió.
  const [elegido, setElegido] = useState<boolean | null>(null);
  const abierto = elegido ?? hecho;
  const resumen = [rpe !== null && `${rpe}, ${DESCRIPCION_RPE[rpe]}`, ficha && etiquetaFicha(ficha), comentario.trim() && "Con comentario"]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="border-t border-ink/10">
      <button
        type="button"
        onClick={() => setElegido(!abierto)}
        aria-expanded={abierto}
        className="flex min-h-14 w-full items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-ink">{titulo ?? "¿Cómo te fue?"}</span>
          {(resumen || !titulo) && <span className="block truncate text-sm text-muted">{resumen || "Esfuerzo y comentario, si querés"}</span>}
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
      </button>

      {/* Sólo viaja si lo marcó: sin marcar, el servidor guarda null en vez de un 5 inventado. */}
      {rpe !== null && <input type="hidden" name={nombreCampoRpe ?? `rpe-${ejercicioId}`} value={rpe} />}
      {ficha && <input type="hidden" name={nombreCampoFicha ?? `ficha-${ejercicioId}`} value={ficha} />}

      <div hidden={!abierto} className="panel-entra">
        <div className="flex flex-col gap-5 pb-2 pt-2">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg font-display text-3xl leading-none ${
                  rpe === null ? "bg-surface-high text-muted" : "bg-cyan-400 text-night"
                }`}
              >
                {rpe ?? "?"}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <label htmlFor={`rpe-${ejercicioId}`} className="text-sm text-muted">
                  Esfuerzo percibido
                </label>
                <span className="font-bold text-ink">{rpe === null ? "Tocá la barra" : DESCRIPCION_RPE[rpe]}</span>
              </span>
              {rpe !== null && <CaraRpe valor={rpe} className="h-9 w-9 shrink-0" />}
            </div>
            <div className="flex flex-col gap-1 px-1">
              <SliderEsfuerzo id={`rpe-${ejercicioId}`} valor={rpe} onChange={onCambiarRpe} />
              <div aria-hidden="true" className="flex justify-between text-sm text-muted">
                <span>1, muy fácil</span>
                <span>10, máximo</span>
              </div>
            </div>
          </div>

          {/* Fichas rápidas: una a la vez, tocar de nuevo la quita. Solo viaja la elegida. */}
          <div role="group" aria-label="Cómo te fue con este ejercicio" className="flex flex-wrap gap-2">
            {FICHAS.map((f) => (
              <button
                key={f.valor}
                type="button"
                aria-pressed={ficha === f.valor}
                onClick={() => onCambiarFicha(alternarFicha(ficha, f.valor))}
                className={`min-h-11 rounded-lg px-3.5 text-sm font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink ${
                  ficha === f.valor ? "bg-ink text-night" : "bg-surface-high text-body hover:text-ink"
                }`}
              >
                {f.etiqueta}
              </button>
            ))}
          </div>

          <textarea
            name={nombreCampoComentario ?? `comentario-${ejercicioId}`}
            value={comentario}
            onChange={(e) => onCambiarComentario(e.target.value)}
            aria-label="Comentario del ejercicio"
            placeholder="¿Te costó particularmente? ¿Algún dolor o incomodidad?"
            rows={2}
            className="w-full rounded-xl bg-night px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-ink"
          />
        </div>
      </div>
    </div>
  );
}
