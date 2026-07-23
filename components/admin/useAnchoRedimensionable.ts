"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Opciones = {
  /** Clave de localStorage; el ancho elegido se recuerda entre sesiones. */
  clave: string;
  porDefecto: number;
  minimo: number;
  maximo: number;
  /**
   * true: el panel está a la izquierda de la manija, arrastrar hacia la
   * derecha lo agranda. false: el panel está a la derecha, arrastrar hacia
   * la izquierda lo agranda.
   */
  crecePararDerecha: boolean;
};

/** Ancho en píxeles controlado por arrastre, con límites y persistencia en localStorage. */
export function useAnchoRedimensionable({ clave, porDefecto, minimo, maximo, crecePararDerecha }: Opciones) {
  const [ancho, setAncho] = useState(porDefecto);
  const cargado = useRef(false);
  const arrastrando = useRef(false);
  const anchoAlEmpezar = useRef(0);
  const xAlEmpezar = useRef(0);

  // Se lee después del primer render (no antes) para que el primer paint del
  // servidor y el del cliente coincidan byte a byte — leer localStorage en el
  // inicializador de useState evitaría este efecto, pero el valor guardado
  // podría diferir del que usó el servidor (que no tiene localStorage) y
  // React marcaría un desajuste de hidratación en el estilo inline que
  // controla el ancho. El ancho guardado se aplica recién acá, un instante
  // después del primer paint, como cualquier preferencia que vive en
  // localStorage.
  useEffect(() => {
    const guardado = window.localStorage.getItem(clave);
    const n = guardado ? Number(guardado) : NaN;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con un sistema externo (localStorage) tras la hidratación; ver comentario arriba del porqué no se puede derivar durante el render
    if (Number.isFinite(n)) setAncho(Math.min(maximo, Math.max(minimo, n)));
    cargado.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cargado.current) return;
    window.localStorage.setItem(clave, String(ancho));
  }, [ancho, clave]);

  useEffect(() => {
    function alMover(e: PointerEvent) {
      if (!arrastrando.current) return;
      const delta = (e.clientX - xAlEmpezar.current) * (crecePararDerecha ? 1 : -1);
      setAncho(Math.min(maximo, Math.max(minimo, anchoAlEmpezar.current + delta)));
    }
    function alSoltar() {
      if (!arrastrando.current) return;
      arrastrando.current = false;
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
    }
    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alSoltar);
    return () => {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);
    };
  }, [crecePararDerecha, maximo, minimo]);

  const alPresionarManija = useCallback(
    (e: React.PointerEvent) => {
      arrastrando.current = true;
      xAlEmpezar.current = e.clientX;
      anchoAlEmpezar.current = ancho;
      document.body.style.setProperty("cursor", "col-resize");
      document.body.style.setProperty("user-select", "none");
    },
    [ancho],
  );

  const restaurar = useCallback(() => setAncho(porDefecto), [porDefecto]);

  return { ancho, alPresionarManija, restaurar };
}
