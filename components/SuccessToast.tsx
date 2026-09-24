"use client";

import { useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

/**
 * Toast de confirmación (glow-blue, tokens del sitio). Se monta/desmonta
 * desde el llamador dentro de un <AnimatePresence> para que la animación
 * de salida se ejecute; ver app/turnos/page.tsx para el uso de referencia.
 */
export function SuccessToast({
  titulo,
  descripcion,
  onClose,
  duracionMs = 5000,
}: {
  titulo: string;
  descripcion: string;
  onClose: () => void;
  duracionMs?: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const t = setTimeout(onClose, duracionMs);
    return () => clearTimeout(t);
  }, [onClose, duracionMs]);

  return (
    <motion.div
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: -16, scale: 0.96 }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: -12, scale: 0.96 }
      }
      transition={{ duration: MOTION_DURATION.panel, ease: EASE_OUT }}
      className="glow-blue pointer-events-auto fixed inset-x-4 top-4 z-50 flex items-center justify-between gap-3 rounded-md bg-surface px-3 py-3 sm:inset-x-auto sm:right-6 sm:w-80"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <Check className="h-4 w-4" strokeWidth={2.5} />
        </div>
        <div>
          <p className="text-sm font-bold text-ink">{titulo}</p>
          <p className="text-xs text-muted">{descripcion}</p>
        </div>
      </div>
      <button
        onClick={onClose}
        aria-label="Cerrar aviso"
        className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-surface-high hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}
