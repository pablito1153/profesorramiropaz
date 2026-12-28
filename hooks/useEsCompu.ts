"use client";

import { useSyncExternalStore } from "react";

/** El mismo corte que `lg:` de Tailwind. */
const CONSULTA = "(min-width: 1024px)";

function suscribir(avisar: () => void) {
  const consulta = window.matchMedia(CONSULTA);
  consulta.addEventListener("change", avisar);
  return () => consulta.removeEventListener("change", avisar);
}

/**
 * Si la pantalla es de compu. Sólo para lo que tiene que existir en UN lugar u
 * otro (el descanso, que suena y vibra); lo que cambia de aspecto va con `lg:`.
 */
export function useEsCompu(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => window.matchMedia(CONSULTA).matches,
    () => false,
  );
}
