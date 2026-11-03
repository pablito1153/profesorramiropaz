"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MessageCircleHeart, X } from "lucide-react";
import { EASE_DRAWER, MOTION_DURATION } from "@/lib/motion";
import { Chat, type AnclaChat } from "./Chat";
import type { Escuchar } from "./useConversacion";
import type { FotosConversacion } from "@/lib/fotos-perfil";

/**
 * La "Conversación con el profe" del alumno: pantalla completa en el celular
 * (con el teclado no tapa la caja: alto `100dvh`) y diálogo en desktop. El chat
 * se monta solo mientras está abierto: cerrado no carga ni escucha nada.
 */
export function ModalConversacion({
  abierta,
  alCerrar,
  alumnoId,
  ancla,
  alQuitarAncla,
  escuchar,
  alLeer,
  fotos,
}: {
  abierta: boolean;
  alCerrar: () => void;
  alumnoId: string;
  ancla: AnclaChat | null;
  alQuitarAncla: () => void;
  escuchar: Escuchar;
  alLeer: () => void;
  fotos?: FotosConversacion;
}) {
  const prefiereMenosMovimiento = useReducedMotion();

  useEffect(() => {
    if (!abierta) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") alCerrar();
    }
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", alTeclear);
    return () => {
      document.body.style.overflow = overflowPrevio;
      window.removeEventListener("keydown", alTeclear);
    };
  }, [abierta, alCerrar]);

  return (
    <AnimatePresence>
      {abierta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          onClick={alCerrar}
          className="fixed inset-0 z-[80] flex items-end justify-center bg-night/90 lg:items-center lg:p-6"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Conversación con el profe"
            initial={{ opacity: 0, transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(0, 6%, 0)" }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{ opacity: 0, transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(0, 6%, 0)" }}
            transition={{ duration: MOTION_DURATION.panel, ease: EASE_DRAWER }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[100dvh] w-full flex-col overflow-hidden bg-surface lg:h-[min(85vh,52rem)] lg:w-[min(92vw,40rem)] lg:rounded-2xl lg:border lg:border-surface-high"
          >
            <header className="flex shrink-0 items-center gap-2 border-b border-surface-high px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
              <MessageCircleHeart className="h-5 w-5 text-blue-light" />
              <h2 className="flex-1 text-sm font-bold text-ink">Conversación con el profe</h2>
              <button
                type="button"
                onClick={alCerrar}
                aria-label="Cerrar"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <Chat
              alumnoId={alumnoId}
              lado="alumno"
              nombreOtro="El profe"
              escuchar={escuchar}
              ancla={ancla}
              alQuitarAncla={alQuitarAncla}
              alLeer={alLeer}
              fotos={fotos}
              className="flex-1"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
