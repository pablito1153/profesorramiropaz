"use client";

import { useEffect } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Trash2, X } from "lucide-react";
import { POSES, fechaTomaLegible, type FotoProgreso } from "@/lib/fotos-progreso";
import { MOTION_DURATION } from "@/lib/motion";

/**
 * Una foto de progreso a pantalla completa, lo más grande que entre sin
 * recortarla. Se cierra con la X, tocando el fondo o con Escape. `onEliminar`
 * sólo lo pasa la pantalla del alumno (el admin mira, no borra).
 */
export function VisorFoto({
  foto,
  onCerrar,
  onEliminar,
  eliminando = false,
}: {
  foto: FotoProgreso | null;
  onCerrar: () => void;
  onEliminar?: (foto: FotoProgreso) => void;
  eliminando?: boolean;
}) {
  useEffect(() => {
    if (!foto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [foto, onCerrar]);

  return (
    <AnimatePresence>
      {foto?.url && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label={`Foto de ${POSES.find((p) => p.pose === foto.pose)?.etiqueta.toLowerCase()} del ${fechaTomaLegible(foto.fecha)}`}
          onClick={onCerrar}
          className="fixed inset-0 z-[80] flex flex-col bg-night/95"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3" onClick={(e) => e.stopPropagation()}>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-celeste-light">
                {POSES.find((p) => p.pose === foto.pose)?.etiqueta}
              </p>
              <p className="truncate text-sm font-bold text-ink">{fechaTomaLegible(foto.fecha)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {onEliminar && (
                <button
                  type="button"
                  onClick={() => onEliminar(foto)}
                  disabled={eliminando}
                  aria-label="Borrar esta foto"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-danger transition-colors hover:bg-surface-high disabled:opacity-50"
                >
                  {eliminando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink transition-colors hover:bg-surface-high"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="relative min-h-0 flex-1 px-2 pb-4">
            <Image
              src={foto.url}
              alt=""
              fill
              unoptimized
              sizes="100vw"
              className="object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
