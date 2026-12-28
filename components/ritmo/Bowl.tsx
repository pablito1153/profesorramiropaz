"use client";

import { ImagenQuieta, Modelo3D } from "./Modelo3D";

const crear = async (canvas: HTMLCanvasElement) => (await import("./bowl-escena")).crearBowl(canvas);

/** El bowl con frutas de Nutrición: gira y, al tocarlo, las frutas saltan. */
export function Bowl() {
  return (
    <Modelo3D
      crear={crear}
      quieto={<ImagenQuieta src="/bowl/quieto.webp?v=3" />}
      pista="Tocalo o giralo"
      recuerdo="rp-bowl-tocado"
      className="personaje-verde"
    />
  );
}
