"use client";

import { MotionConfig } from "framer-motion";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

/**
 * Una sola configuración para todo el movimiento de la aplicación.
 * `reducedMotion="user"` elimina desplazamientos y escalas de Motion cuando
 * el sistema operativo lo pide, pero conserva fundidos y cambios de color que
 * siguen explicando qué cambió en pantalla.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}>
      {children}
    </MotionConfig>
  );
}
