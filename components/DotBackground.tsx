"use client";

import { useEffect, useRef } from "react";

/**
 * Fondo de puntos fijo. El halo que sigue el mouse en desktop se mueve
 * pisando custom properties CSS directo en el DOM (sin useState) para
 * que trackear el mouse no dispare un re-render de React por frame.
 */
export function DotBackground() {
  const hoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hover = hoverRef.current;
    if (!hover) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let x = 0;
    let y = 0;

    function onMove(e: MouseEvent) {
      x = e.clientX;
      y = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        hover!.style.setProperty("--mx", `${x}px`);
        hover!.style.setProperty("--my", `${y}px`);
        raf = 0;
      });
    }

    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mousemove", onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="rain-bg" aria-hidden="true">
      <div ref={hoverRef} className="rain-bg-hover" />
    </div>
  );
}
