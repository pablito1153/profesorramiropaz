"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_OUT } from "@/lib/motion";

/**
 * El número de un reloj ("4:07", "12:00", "1:02:15") con cada dígito en su
 * propia caja de ancho fijo: las letras de los títulos no traen cifras parejas, y sin esto
 * el número entero baila de costado cada segundo. El dígito que cambia entra
 * desde arriba y el viejo sale hacia abajo, como un contador mecánico; con
 * movimiento reducido, cambia en el lugar.
 *
 * El tamaño y el color los pone quien lo usa (`className`), en `em`, así los
 * separadores y las cajas escalan solos.
 */
export function DigitosReloj({ texto, className = "" }: { texto: string; className?: string }) {
  const reducir = useReducedMotion();
  const caracteres = [...texto];

  return (
    <span className={`inline-flex items-baseline font-display leading-none ${className}`} aria-hidden="true">
      {caracteres.map((c, i) => {
        // La posición contando desde la derecha: cuando "10:00" pasa a "9:59"
        // los segundos siguen siendo las mismas cajas y no se reanima todo.
        const lugar = caracteres.length - i;
        if (c === ":") {
          return (
            <span key={`sep-${lugar}`} className="relative -top-[0.06em] w-[0.26em] text-center opacity-80">
              :
            </span>
          );
        }
        return (
          <span key={`dig-${lugar}`} className="relative inline-block w-[var(--ancho-digito,0.5em)] overflow-hidden text-center [clip-path:inset(-0.1em_-0.2em)]">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={c}
                className="inline-block"
                initial={reducir ? { opacity: 0 } : { y: "-0.45em", opacity: 0, filter: "blur(2px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={reducir ? { opacity: 0 } : { y: "0.45em", opacity: 0, filter: "blur(2px)" }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
              >
                {c}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}
