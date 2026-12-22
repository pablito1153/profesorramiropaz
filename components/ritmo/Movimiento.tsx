"use client";

import { useEffect, useRef } from "react";

/** Tomas reales del gimnasio de Rami, en loop corto y sin audio. En ninguna se reconoce la cara de quien entrena. */
export type Toma = "fuerza" | "movilidad" | "potencia" | "correr";

const POR_DIA: Toma[] = ["potencia", "movilidad", "fuerza"];

/** Cada día de la semana abre con una toma distinta. */
export function tomaDelDia(numeroDia: number): Toma {
  return POR_DIA[(numeroDia - 1 + POR_DIA.length) % POR_DIA.length];
}

/**
 * El video de fondo de una portada. Arranca desde el código y no con
 * `autoplay`: así, con "reducir movimiento" o ahorro de datos, queda la imagen
 * quieta y el video ni se descarga. Fuera de la vista se pausa.
 */
export function Movimiento({ toma }: { toma: Toma }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const ahorra = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (ahorra || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observador = new IntersectionObserver(([entrada]) => {
      // Si el navegador no lo deja arrancar (modo de bajo consumo), queda la imagen.
      if (entrada.isIntersecting) void video.play().catch(() => {});
      else video.pause();
    });
    observador.observe(video);
    return () => observador.disconnect();
  }, [toma]);

  return (
    <video
      key={toma}
      ref={ref}
      src={`/movimiento/${toma}.mp4`}
      poster={`/movimiento/${toma}.webp`}
      muted
      loop
      playsInline
      preload="none"
      disablePictureInPicture
      tabIndex={-1}
    />
  );
}
