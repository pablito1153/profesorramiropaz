"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * La hora actual (`Date.now()`), refrescada cada `intervaloMs` mientras
 * `activo` sea true y cada vez que la pestaña vuelve a primer plano. El reloj
 * de AMRAP/EMOM la usa para CALCULAR el tiempo desde el inicio (ver `Reloj` en
 * lib/bloques-cronometrados.ts): el intervalo sólo decide cada cuánto se
 * repinta, no cuánto tiempo pasó, así que si el navegador lo frena en segundo
 * plano no se atrasa nada.
 *
 * Devuelve también `refrescar`, para tomar la hora en el momento de un toque
 * (ej. al apretar "Empezar") sin esperar al próximo tick.
 */
export function useAhora(activo: boolean, intervaloMs = 250): [number, () => void] {
  const [ahora, setAhora] = useState(() => Date.now());
  const refrescar = useCallback(() => setAhora(Date.now()), []);

  useEffect(() => {
    if (!activo) return;
    const id = window.setInterval(refrescar, intervaloMs);
    document.addEventListener("visibilitychange", refrescar);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refrescar);
    };
  }, [activo, intervaloMs, refrescar]);

  return [ahora, refrescar];
}
