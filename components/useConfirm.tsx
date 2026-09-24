"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle } from "lucide-react";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Reservado para el flujo normal (relleno azul); las 3 confirmaciones actuales son destructivas. */
  danger?: boolean;
};

type ConfirmState = ConfirmOptions & {
  resolve: (value: boolean) => void;
};

/**
 * Reemplazo de window.confirm() con la estética del sitio. Devuelve una
 * promesa igual que el nativo (`if (!(await confirm({...}))) return;`),
 * así los call sites no cambian de forma, solo de fuente del "sí/no".
 */
export function useConfirm() {
  const [state, setState] = useState<ConfirmState | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setState({ danger: true, ...options, resolve });
    });
  }, []);

  function responder(valor: boolean) {
    state?.resolve(valor);
    setState(null);
  }

  useEffect(() => {
    if (!state) return;
    cancelRef.current?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") responder(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const dialog = (
    <AnimatePresence>
      {state && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-night/80 p-4 sm:items-center"
          onClick={() => responder(false)}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby={
              state.description ? "confirm-dialog-description" : undefined
            }
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 24, scale: 0.97 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 16, scale: 0.97 }
            }
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-sm flex-col gap-4 rounded-lg bg-surface p-6"
          >
            <div className="flex items-start gap-3">
              {state.danger && (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-high text-danger">
                  <AlertTriangle className="h-5 w-5" />
                </span>
              )}
              <div className="flex flex-col gap-1.5">
                <h2
                  id="confirm-dialog-title"
                  className="font-display text-2xl uppercase leading-none tracking-tight text-ink"
                >
                  {state.title}
                </h2>
                {state.description && (
                  <p
                    id="confirm-dialog-description"
                    className="text-sm text-body"
                  >
                    {state.description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-3">
              <button
                ref={cancelRef}
                type="button"
                onClick={() => responder(false)}
                className="flex-1 rounded-full border border-surface-high bg-transparent py-3 font-bold text-body transition-colors hover:border-blue-light hover:text-ink"
              >
                {state.cancelLabel ?? "Cancelar"}
              </button>
              <button
                type="button"
                onClick={() => responder(true)}
                className={
                  state.danger
                    ? "glow-danger flex-1 rounded-full bg-danger py-3 font-bold text-night transition-transform hover:-translate-y-0.5"
                    : "glow-blue flex-1 rounded-full bg-blue py-3 font-bold text-ink transition-transform hover:-translate-y-0.5"
                }
              >
                {state.confirmLabel ?? "Confirmar"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return { confirm, dialog };
}
