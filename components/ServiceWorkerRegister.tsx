"use client";

import { useEffect } from "react";
import { iniciarCapturaInstalacion } from "@/lib/instalacion";

export function ServiceWorkerRegister() {
  useEffect(() => {
    // Va primero y también en desarrollo: el ofrecimiento de instalar llega una sola vez, al cargar.
    iniciarCapturaInstalacion();
    if (!("serviceWorker" in navigator)) return;
    // Solo en producción: en desarrollo los archivos de /_next/static/
    // cambian de contenido en cada reinicio del servidor sin que la URL
    // cambie igual que en un build de producción, y el service worker los
    // cachea "cache-first" (ver public/sw.js). Eso deja al navegador
    // sirviendo JS/CSS viejo de forma persistente, sobreviviendo incluso a
    // un reinicio del servidor o un borrado de .next, porque el caché vive
    // en el navegador, no en el proyecto.
    if (process.env.NODE_ENV !== "production") {
      // Y si quedó uno registrado de haber corrido el build de producción en
      // este mismo localhost, se da de baja con su caché: si no, sigue
      // sirviendo CSS viejo en cada recarga aunque acá no se registre.
      navigator.serviceWorker
        .getRegistrations()
        .then((registros) => Promise.all(registros.map((r) => r.unregister())))
        .then(() => caches.keys())
        .then((claves) => Promise.all(claves.filter((c) => c.startsWith("rp-")).map((c) => caches.delete(c))))
        .catch(() => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return null;
}
