"use client";

import { useEffect, useRef, useState } from "react";

const AVISO_GUARDAR = "Es una versión de prueba: esto no se guarda.";

/**
 * Mantiene la demo aislada. Lo que se quiera guardar en el servidor sale sin
 * las cookies de quien mira (si tiene la sesión abierta, tampoco toca su
 * cuenta), y los enlaces a pantallas que piden cuenta avisan en vez de llevar
 * al login.
 */
export function GuardaDemo() {
  const [aviso, setAviso] = useState<string | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    function avisar(texto: string) {
      setAviso(texto);
      clearTimeout(reloj.current);
      reloj.current = setTimeout(() => setAviso(null), 3500);
    }

    const fetchOriginal = window.fetch;
    window.fetch = (entrada, opciones) => {
      const metodo = opciones?.method ?? (entrada instanceof Request ? entrada.method : "GET");
      if (metodo.toUpperCase() === "GET") return fetchOriginal(entrada, opciones);
      // Sólo las acciones del servidor son "guardar algo"; las métricas y demás no avisan.
      if (new Headers(opciones?.headers).has("next-action")) avisar(AVISO_GUARDAR);
      return fetchOriginal(entrada, { ...opciones, credentials: "omit" });
    };

    function alTocar(e: MouseEvent) {
      const enlace = (e.target as Element).closest?.("a");
      if (!enlace || enlace.origin !== window.location.origin) return;
      if (enlace.pathname === "/demo" || enlace.pathname.startsWith("/demo/")) return;
      e.preventDefault();
      e.stopPropagation();
      avisar("Esa pantalla no está en la versión de prueba.");
    }
    document.addEventListener("click", alTocar, true);

    return () => {
      window.fetch = fetchOriginal;
      document.removeEventListener("click", alTocar, true);
      clearTimeout(reloj.current);
    };
  }, []);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-4 z-[95] flex justify-center">
      {aviso && <p className="rounded-lg bg-white px-4 py-3 text-sm font-bold text-night">{aviso}</p>}
    </div>
  );
}
