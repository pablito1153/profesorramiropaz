"use client";

import { useEffect } from "react";

/**
 * Avisa antes de abandonar una pantalla con cambios sin guardar en el servidor.
 *
 * - Recarga/cierre de pestaña: `beforeunload` (sólo para advertir; NO se confía
 *   en él para guardar nada, eso lo hace el autoguardado local).
 * - Navegación interna de Next (links del menú, `<Link>`): el App Router no
 *   expone eventos de ruta, así que se intercepta el click en cualquier ancla
 *   de la misma app que cambie de página.
 *
 * El botón "atrás" del navegador no se intercepta (no hay forma confiable en el
 * App Router): ahí la red de seguridad es la copia local.
 */
export function useAvisoSalida(activo: boolean, mensaje: string) {
  useEffect(() => {
    if (!activo) return;

    function alCerrar(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }

    function alHacerClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const ancla = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!ancla || (ancla.target && ancla.target !== "_self") || ancla.hasAttribute("download")) return;
      const destino = new URL(ancla.href, window.location.href);
      if (destino.origin !== window.location.origin) return; // los externos los cubre beforeunload
      if (destino.pathname === window.location.pathname && destino.search === window.location.search) return;
      if (!window.confirm(mensaje)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", alCerrar);
    document.addEventListener("click", alHacerClick, true);
    return () => {
      window.removeEventListener("beforeunload", alCerrar);
      document.removeEventListener("click", alHacerClick, true);
    };
  }, [activo, mensaje]);
}
