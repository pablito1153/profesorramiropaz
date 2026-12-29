"use client";

import { useEffect, useRef } from "react";

/**
 * Las tomas de la portada, una por día: `public/movimiento/<nombre>.mp4` (loop
 * corto, sin audio, 720×900) y su primer cuadro en `.webp`. Son PROVISORIAS, de
 * alumnos y sin que se les reconozca la cara: van a ser videos de Rami.
 */
const TOMAS = ["fuerza", "movilidad", "potencia", "correr"] as const;
export type Toma = (typeof TOMAS)[number];

/** La toma del día `numeroDia` (desde 1); si hay más días que tomas, se repiten. */
export function tomaDelDia(numeroDia: number): Toma {
  return TOMAS[(numeroDia - 1) % TOMAS.length];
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
    <div className="portada-media">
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
    </div>
  );
}
