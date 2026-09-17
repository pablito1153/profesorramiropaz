"use client";

import { useRef } from "react";

/** Mínimo recorrido horizontal (px) para que cuente como swipe y no como un tap con la mano temblorosa. */
const MINIMO_HORIZONTAL = 48;

/**
 * Swipe horizontal para pasar de semana/mes en los calendarios de la Agenda.
 *
 * Con `touchstart`/`touchend` sueltos y no con el `drag` de framer-motion: la
 * grilla está hecha de botones: un contenedor arrastrable se queda con el
 * gesto y los taps en los días dejan de registrarse. Así, en cambio, el
 * navegador sigue tratando cada toque como un toque normal y acá sólo se mira,
 * al soltar, cuánto se movió el dedo.
 *
 * Sólo dispara si el movimiento fue claramente más horizontal que vertical
 * (`Math.abs(dx) > Math.abs(dy)`): si no, el gesto era scroll de la página y
 * cambiar de mes en el medio sería justo lo que el dedo no pidió.
 */
export function useSwipeHorizontal(onSwipe: (delta: -1 | 1) => void) {
  const inicio = useRef<{ x: number; y: number } | null>(null);

  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      inicio.current = { x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const desde = inicio.current;
      inicio.current = null;
      if (!desde) return;

      const t = e.changedTouches[0];
      const dx = t.clientX - desde.x;
      const dy = t.clientY - desde.y;
      if (Math.abs(dx) < MINIMO_HORIZONTAL || Math.abs(dx) <= Math.abs(dy)) return;

      // Arrastrar hacia la izquierda avanza (como pasar una hoja), hacia la derecha retrocede.
      onSwipe(dx < 0 ? 1 : -1);
    },
  };
}
