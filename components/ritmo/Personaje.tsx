"use client";

import { useCallback } from "react";
import type { Ejercicio } from "@/lib/personaje";
import { ImagenQuieta, Modelo3D } from "./Modelo3D";

/** El personaje de RP haciendo el ejercicio del día: gira y salta al tocarlo. */
export function Personaje({ ejercicio }: { ejercicio: Ejercicio }) {
  const crear = useCallback(
    async (canvas: HTMLCanvasElement) => (await import("./personaje-escena")).crearEscena(canvas, ejercicio),
    [ejercicio],
  );
  return (
    <Modelo3D
      crear={crear}
      quieto={<ImagenQuieta src={`/personaje/${ejercicio}.webp?v=2`} />}
      pista="Tocalo o giralo"
      recuerdo="rp-personaje-tocado"
    />
  );
}
