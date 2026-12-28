"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { PanelDescanso, type Descanso } from "./PanelDescanso";

/** Lo único que hay que tocar ahora: marcar la serie, pasar al que sigue o terminar. */
export type Accion = {
  etiqueta: string;
  /** Sobre qué: el ejercicio. */
  contexto?: string;
  /** Lo que se va a guardar ("12 × 16 kg"). */
  detalle?: string;
  /** Verde = queda hecho; rojo = arrancar el reloj; blanco = pasar a otra cosa; tenue = falta un dato. */
  tono: "verde" | "rojo" | "blanco" | "tenue";
  icono: ReactNode;
  ocupada?: boolean;
  alTocar: () => void;
};

const TONOS: Record<Accion["tono"], string> = {
  verde: "fondo-hecho",
  rojo: "bg-blue text-ink",
  blanco: "bg-ink text-night",
  tenue: "bg-surface-high text-ink",
};

/**
 * El botón principal del entrenamiento y, encima, el descanso en curso. En el
 * celular va fijo abajo, en lugar de la navegación; en compu, al pie del
 * registro. El botón no cambia de lugar mientras se descansa: quien no quiere
 * esperar marca la serie que sigue y listo.
 */
export function BarraAccion({
  accion,
  descanso,
  onCambiarDescanso,
  onCerrarDescanso,
}: {
  accion: Accion;
  descanso: Descanso | null;
  onCambiarDescanso: (descanso: Descanso) => void;
  onCerrarDescanso: () => void;
}) {
  const reducir = useReducedMotion();
  const fuera = { opacity: 0, transform: reducir ? "translate3d(0,0,0)" : "translate3d(0,14px,0)" };
  return (
    <div className="flex flex-col gap-2 [.barra-entrenamiento_&]:gap-0">
      <AnimatePresence initial={false}>
        {descanso && (
          <motion.div
            initial={fuera}
            animate={{ opacity: 1, transform: "translate3d(0,0,0)" }}
            exit={{ opacity: 0, transition: { duration: MOTION_DURATION.press } }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
          >
            <PanelDescanso descanso={descanso} onCambiar={onCambiarDescanso} onCerrar={onCerrarDescanso} />
          </motion.div>
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={accion.alTocar}
        disabled={accion.ocupada}
        className={`accion relative flex min-h-19 w-full items-center gap-3.5 rounded-2xl px-5 py-3 text-left outline-none transition-[background-color,filter,transform] duration-150 active:brightness-90 focus-visible:underline focus-visible:decoration-2 focus-visible:underline-offset-4 disabled:opacity-70 [@media(hover:hover)]:hover:brightness-110 ${TONOS[accion.tono]}`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center">
          {accion.ocupada ? <Loader2 className="h-7 w-7 animate-spin" /> : accion.icono}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-display text-[1.75rem] leading-none">{accion.etiqueta}</span>
          {accion.contexto && <span className="truncate text-sm font-medium leading-tight">{accion.contexto}</span>}
        </span>
        {accion.detalle && (
          <span className={`shrink-0 text-right font-bold tabular-nums leading-tight ${accion.detalle.length > 13 ? "max-w-[8.5rem] text-base" : "text-xl"}`}>
            {accion.detalle}
          </span>
        )}
      </button>
    </div>
  );
}
