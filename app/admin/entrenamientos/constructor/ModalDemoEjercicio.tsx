"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

export type DemoEjercicio = { nombre: string; media: MediaEjercicio[] } | null;

/**
 * Video (o foto) de referencia a pantalla completa. Mismo lenguaje visual que
 * el visor de PlanSoloLectura/RegistrarEntrenamiento del lado del alumno,
 * pero acá el "?" abre directo en el primer media — sin el paso intermedio de
 * elegir una miniatura — porque el objetivo es reconocer el ejercicio rápido
 * mientras se arma la rutina, no explorar la galería completa.
 */
export function ModalDemoEjercicio({ demo, onCerrar }: { demo: DemoEjercicio; onCerrar: () => void }) {
  useEffect(() => {
    if (!demo) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [demo, onCerrar]);

  const principal = demo?.media[0] ?? null;

  return (
    <AnimatePresence>
      {demo && principal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label={`Demostración de ${demo.nombre}`}
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
          >
            <X className="h-5 w-5" />
          </button>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-full max-w-full flex-col items-center gap-2"
          >
            <p className="px-2 text-center text-sm font-bold uppercase tracking-wide text-ink">{demo.nombre}</p>
            {principal.tipo === "imagen" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={principal.url}
                alt={demo.nombre}
                className="max-h-[80vh] max-w-full rounded-md object-contain"
              />
            ) : (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${principal.url}?autoplay=1&rel=0`}
                title={`Demostración de ${demo.nombre}`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="aspect-video h-[65vh] max-h-[80vh] w-[90vw] max-w-3xl rounded-md"
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
