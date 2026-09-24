"use client";

import { useEffect } from "react";

/**
 * Mantiene la pantalla encendida mientras `activo` sea true (Screen Wake Lock
 * API), para que el celular no se bloquee en medio de un AMRAP/EMOM. El
 * navegador suelta el lock solo cuando la pestaña pasa a segundo plano, así
 * que se vuelve a pedir al volver.
 *
 * Donde no existe (Safari viejo, algunos Android) no hace nada: el reloj se
 * calcula por timestamps, así que aunque la pantalla se apague, al volver
 * sigue marcando bien.
 */
export function useWakeLock(activo: boolean): void {
  useEffect(() => {
    if (!activo || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;

    let lock: WakeLockSentinel | null = null;
    let cancelado = false;

    async function pedir() {
      try {
        const nuevo = await navigator.wakeLock.request("screen");
        if (cancelado) {
          void nuevo.release().catch(() => {});
          return;
        }
        lock = nuevo;
      } catch {
        // Sin permiso o sin batería: seguimos sin lock.
      }
    }

    function alCambiarVisibilidad() {
      if (document.visibilityState === "visible" && !cancelado) void pedir();
    }

    void pedir();
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      void lock?.release().catch(() => {});
    };
  }, [activo]);
}
