"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

function suscribir(avisar: () => void) {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
}

/**
 * Si el navegador cree que hay internet, y si acaba de volver (por unos
 * segundos, para mostrar "Conexión recuperada" sin dejarlo fijo).
 *
 * `navigator.onLine` sólo dice "hay una red", no "llego a Supabase": un false
 * es confiable, un true no. Por eso un guardado que falla por red también se
 * trata como falta de conexión (ver `conProteccionDeRed`).
 */
export function useConexion(): { enLinea: boolean; recuperada: boolean } {
  const enLinea = useSyncExternalStore(
    suscribir,
    () => navigator.onLine,
    () => true,
  );
  const [recuperada, setRecuperada] = useState(false);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    function alVolver() {
      setRecuperada(true);
      clearTimeout(t);
      t = setTimeout(() => setRecuperada(false), 6000);
    }
    function alPerder() {
      clearTimeout(t);
      setRecuperada(false);
    }
    window.addEventListener("online", alVolver);
    window.addEventListener("offline", alPerder);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", alVolver);
      window.removeEventListener("offline", alPerder);
    };
  }, []);

  return { enLinea, recuperada };
}
