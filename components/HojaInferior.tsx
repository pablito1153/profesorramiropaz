"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { EASE_DRAWER, MOTION_DURATION } from "@/lib/motion";

/**
 * Bottom sheet compartido — mismo backdrop + Escape-para-cerrar que
 * `ModalNav` (app/entrenamientos/NavEntrenamientos.tsx) y `useConfirm`, pero
 * deslizando desde abajo con esquinas redondeadas arriba, para elegir o
 * completar cosas chicas en mobile en vez de un modal centrado. Usado por
 * el selector de receta y "Copiar comidas" de la Agenda de Nutrición, y por
 * "Sugerir una receta".
 */
export function HojaInferior({
  abierto,
  etiqueta,
  onCerrar,
  children,
}: {
  abierto: boolean;
  etiqueta: string;
  onCerrar: () => void;
  children: React.ReactNode;
}) {
  const prefiereMenosMovimiento = useReducedMotion();

  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label={etiqueta}
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-night/90 sm:items-center sm:p-4"
        >
          <motion.div
            initial={{
              opacity: 0,
              transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
            }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{
              opacity: 0,
              transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(0, 100%, 0)",
            }}
            transition={{ duration: MOTION_DURATION.panel, ease: EASE_DRAWER }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[85vh] w-full flex-col rounded-t-2xl bg-surface-high sm:max-h-[80vh] sm:w-[min(92vw,28rem)] sm:rounded-2xl"
          >
            <div className="flex shrink-0 items-center justify-center pt-2.5 sm:hidden">
              <span aria-hidden="true" className="h-1 w-10 rounded-full bg-muted/40" />
            </div>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink transition-colors hover:text-blue-light"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scroll-blue p-5 pt-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
