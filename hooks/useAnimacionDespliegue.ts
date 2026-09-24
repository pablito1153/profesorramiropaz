"use client";

import { useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

/** Apertura compartida para paneles que despliegan contenido vertical. */
export function useAnimacionDespliegue(abierto: boolean) {
  const contenidoRef = useRef<HTMLDivElement>(null);
  const reducirMovimiento = useReducedMotion();

  useLayoutEffect(() => {
    const contenido = contenidoRef.current;
    if (!abierto || !contenido || reducirMovimiento) return;

    const alturaFinal = contenido.getBoundingClientRect().height;
    const animacion = contenido.animate(
      [
        { height: "0px", opacity: 0, transform: "translateY(-10px)" },
        { height: `${alturaFinal}px`, opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: 360,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "both",
      },
    );

    void animacion.finished.then(() => animacion.cancel()).catch(() => {});
    return () => animacion.cancel();
  }, [abierto, reducirMovimiento]);

  return contenidoRef;
}
