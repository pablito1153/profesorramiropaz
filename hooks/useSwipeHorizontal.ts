"use client";

import { useEffect, useRef } from "react";

/** Mínimo recorrido horizontal (px) para que cuente como swipe y no como un tap con la mano temblorosa. */
const MINIMO_HORIZONTAL = 48;
const MINIMO_FLICK = 24;
const VELOCIDAD_FLICK = 0.45;
const UMBRAL_EJE = 8;

/**
 * Swipe horizontal: pasar de semana/mes en los calendarios de Mis comidas y
 * de slide en la presentación de Novedades.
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
export function useSwipeHorizontal(onSwipe: (delta: -1 | 1) => void, animarGesto = true) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const inicio = useRef<{ x: number; y: number; tiempo: number; eje: "horizontal" | "vertical" | null } | null>(
    null,
  );
  const cuadro = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (cuadro.current !== null) cancelAnimationFrame(cuadro.current);
    },
    [],
  );

  function moverVisualmente(dx: number, volver = false) {
    if (!animarGesto || !contenedorRef.current) return;
    const el = contenedorRef.current;
    el.style.transition = volver ? "transform 160ms cubic-bezier(0.23, 1, 0.32, 1)" : "none";
    const recorrido = volver ? 0 : Math.sign(dx) * Math.min(Math.abs(dx) * 0.55, 72);
    if (cuadro.current !== null) cancelAnimationFrame(cuadro.current);
    cuadro.current = requestAnimationFrame(() => {
      el.style.transform = `translate3d(${recorrido}px, 0, 0)`;
      cuadro.current = null;
    });
  }

  return {
    ref: contenedorRef,
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      inicio.current = { x: t.clientX, y: t.clientY, tiempo: performance.now(), eje: null };
      if (contenedorRef.current) contenedorRef.current.style.transition = "none";
    },
    onTouchMove: (e: React.TouchEvent) => {
      const desde = inicio.current;
      if (!desde) return;
      const t = e.touches[0];
      const dx = t.clientX - desde.x;
      const dy = t.clientY - desde.y;

      if (!desde.eje && Math.max(Math.abs(dx), Math.abs(dy)) >= UMBRAL_EJE) {
        desde.eje = Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
      }
      if (desde.eje !== "horizontal") return;
      e.preventDefault();
      moverVisualmente(dx);
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const desde = inicio.current;
      inicio.current = null;
      if (!desde) return;

      const t = e.changedTouches[0];
      const dx = t.clientX - desde.x;
      const dy = t.clientY - desde.y;
      const velocidad = Math.abs(dx) / Math.max(performance.now() - desde.tiempo, 1);
      const esHorizontal = desde.eje === "horizontal" && Math.abs(dx) > Math.abs(dy);
      const alcanzaDistancia = Math.abs(dx) >= MINIMO_HORIZONTAL;
      const esFlick = Math.abs(dx) >= MINIMO_FLICK && velocidad >= VELOCIDAD_FLICK;
      moverVisualmente(0, true);
      if (!esHorizontal || (!alcanzaDistancia && !esFlick)) return;

      // Arrastrar hacia la izquierda avanza (como pasar una hoja), hacia la derecha retrocede.
      onSwipe(dx < 0 ? 1 : -1);
    },
    onTouchCancel: () => {
      inicio.current = null;
      moverVisualmente(0, true);
    },
  };
}
