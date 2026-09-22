"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HelpCircle, X } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

/** Botón flotante de ayuda: explica en pasos cómo usar la página actual. */
export function HelpButton({ titulo, pasos }: { titulo: string; pasos: string[] }) {
  const [abierto, setAbierto] = useState(false);
  const prefiereMenosMovimiento = useReducedMotion();

  useEffect(() => {
    if (!abierto) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setAbierto(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abierto]);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label="Cómo funciona esta página"
        className="glow-blue fixed right-4 top-4 z-40 flex h-10 w-10 items-center justify-center rounded-full bg-blue text-ink transition-transform hover:-translate-y-0.5"
      >
        <HelpCircle className="h-5 w-5" strokeWidth={2.5} />
      </button>

      <AnimatePresence>
        {abierto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION.base }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-night/80 p-4 sm:items-center"
            onClick={() => setAbierto(false)}
          >
            <motion.div
              initial={{
                opacity: 0,
                transform: prefiereMenosMovimiento
                  ? "translate3d(0, 0, 0) scale(1)"
                  : "translate3d(0, 24px, 0) scale(0.97)",
              }}
              animate={{ opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }}
              exit={{
                opacity: 0,
                transform: prefiereMenosMovimiento
                  ? "translate3d(0, 0, 0) scale(1)"
                  : "translate3d(0, 16px, 0) scale(0.97)",
              }}
              transition={{ duration: MOTION_DURATION.panel, ease: EASE_OUT }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-lg bg-surface p-6"
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
                  {titulo}
                </h2>
                <button
                  type="button"
                  onClick={() => setAbierto(false)}
                  aria-label="Cerrar"
                  className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-surface-high hover:text-ink"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="flex flex-col gap-3">
                {pasos.map((paso, i) => (
                  <li key={i} className="flex gap-3 text-sm text-body">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue text-xs font-extrabold text-ink">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{paso}</span>
                  </li>
                ))}
              </ol>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
