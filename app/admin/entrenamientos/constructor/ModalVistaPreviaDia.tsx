"use client";

import { useEffect, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Smartphone, X } from "lucide-react";
import type { BloquePlanificado } from "@/lib/rutinas";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { RegistrarEntrenamiento } from "@/app/entrenamientos/RegistrarEntrenamiento";
import { conMediaDelCatalogo, type Ejercicio } from "./tipos";

/**
 * Cómo le va a llegar el día al alumno. Adentro no hay una maqueta: es el
 * mismo `RegistrarEntrenamiento` que usa el alumno, en modo vista previa
 * (deshabilitado y sin poder guardar). Esa es toda la gracia — una copia
 * paralela se despegaría de la realidad al primer cambio.
 *
 * El ancho imita el de un teléfono a propósito: el profe arma la rutina en una
 * grilla de escritorio, pero el alumno la abre en el celular, y ahí es donde se
 * nota si un bloque quedó larguísimo o un nombre no entra.
 */
export function ModalVistaPreviaDia({
  abierto,
  titulo,
  plan,
  catalogo,
  onCerrar,
}: {
  abierto: boolean;
  titulo: string;
  plan: BloquePlanificado[];
  /** Para las fotos/videos de demostración: no vienen con el plan del admin. */
  catalogo: Ejercicio[];
  onCerrar: () => void;
}) {
  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  // Cerrado no se arma nada: el modal vive montado al lado del editor y, si
  // no, cada tecla del constructor recorrería el catálogo entero (~1300
  // ejercicios). Al cerrar, AnimatePresence sigue mostrando el contenido del
  // último render abierto mientras dura la salida.
  const conContenido = useMemo(
    () => (abierto ? conMediaDelCatalogo(plan, catalogo).filter((b) => b.ejercicios.length > 0) : []),
    [abierto, plan, catalogo],
  );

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
          aria-label={`Vista previa de ${titulo}`}
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            // Alto fijo, no `max-h`: con un máximo, el modal crece y se achica
            // cada vez que se abre o cierra un bloque, y la tarjeta salta bajo
            // el cursor. Acá el marco queda quieto y lo único que cambia es el
            // contenido, que scrollea adentro.
            className="flex h-[85vh] w-[min(95vw,30rem)] flex-col gap-4 rounded-lg bg-surface-high p-5"
          >
            <div className="flex shrink-0 items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-ink">
                  <Smartphone className="h-4 w-4 shrink-0 text-blue-light" />
                  Así lo ve el alumno
                </p>
                <p className="truncate text-xs text-muted">{titulo}</p>
              </div>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar"
                className="shrink-0 text-muted transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div data-vista-alumno className="scroll-blue min-h-0 flex-1 overflow-y-auto rounded-xl bg-night px-3">
              {conContenido.length === 0 ? (
                <p className="rounded-lg bg-surface p-6 text-center text-sm text-muted">
                  Este día todavía no tiene ejercicios: el alumno vería un aviso de que el profe no cargó nada.
                </p>
              ) : (
                <RegistrarEntrenamiento
                  diaId="vista-previa"
                  plan={conContenido}
                  // La referencia de "última vez" sale del historial del propio
                  // alumno leído con su sesión: acá no está disponible y se
                  // muestra vacía, como le pasa a un ejercicio que nunca hizo.
                  ultimosRegistros={{}}
                  vistaPrevia
                />
              )}
            </div>

            <button
              type="button"
              onClick={onCerrar}
              className="shrink-0 rounded-full bg-blue-light py-2 text-sm font-bold text-night transition-colors hover:brightness-110"
            >
              Cerrar vista previa
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
