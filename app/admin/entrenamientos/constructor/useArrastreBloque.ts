"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const UMBRAL_MOUSE = 6; // px antes de considerar que es un arrastre y no un click
const RETARDO_TOUCH = 220; // ms de presión sostenida para arrancar en pantalla táctil

/** A qué índice de bloque corresponde una posición Y, mirando el DOM en vivo (nunca son más de un puñado de bloques por día, así que no hace falta cachear medidas). */
function bloqueEnPosicion(y: number): number {
  const bloques = Array.from(document.querySelectorAll<HTMLElement>('[data-zona="bloque"]'));
  for (let i = 0; i < bloques.length; i++) {
    const rect = bloques[i].getBoundingClientRect();
    if (y < rect.top + rect.height / 2) return i;
  }
  return Math.max(0, bloques.length - 1);
}

type Pendiente = {
  indice: number;
  xInicial: number;
  yInicial: number;
  temporizador: number | null;
  esTactil: boolean;
};

/**
 * Arrastre para reordenar bloques enteros dentro del día — mucho más simple
 * que `useArrastre` (que maneja ejercicios yendo y viniendo del cajón): acá
 * sólo hay una lista y sólo se reordena, sin zonas de "nuevo bloque" ni
 * "cancelar". Reordena en vivo a medida que el cursor cruza el punto medio
 * de un bloque vecino (igual que arrastrar filas en Trello/Linear), en vez
 * de esperar a soltar.
 */
export function useArrastreBloque(onReordenar: (desde: number, hasta: number) => void) {
  const [indiceArrastrado, setIndiceArrastrado] = useState<number | null>(null);
  const pendiente = useRef<Pendiente | null>(null);
  const actual = useRef<number | null>(null);
  const alReordenar = useRef(onReordenar);

  useEffect(() => {
    alReordenar.current = onReordenar;
  }, [onReordenar]);

  const limpiar = useCallback(() => {
    if (pendiente.current?.temporizador) window.clearTimeout(pendiente.current.temporizador);
    pendiente.current = null;
    actual.current = null;
    setIndiceArrastrado(null);
    document.body.style.removeProperty("user-select");
    document.body.style.removeProperty("cursor");
  }, []);

  const arrancar = useCallback((indice: number) => {
    actual.current = indice;
    setIndiceArrastrado(indice);
    document.body.style.setProperty("user-select", "none");
    document.body.style.setProperty("cursor", "grabbing");
  }, []);

  useEffect(() => {
    function alMover(e: PointerEvent) {
      const p = pendiente.current;
      if (p && actual.current === null) {
        const dist = Math.hypot(e.clientX - p.xInicial, e.clientY - p.yInicial);
        if (p.esTactil) {
          if (dist > UMBRAL_MOUSE) limpiar(); // se movió antes de tiempo: era scroll, no arrastre
          return;
        }
        if (dist < UMBRAL_MOUSE) return;
        arrancar(p.indice);
      }

      if (actual.current === null) return;
      e.preventDefault();
      const destino = bloqueEnPosicion(e.clientY);
      if (destino !== actual.current) {
        alReordenar.current(actual.current, destino);
        actual.current = destino;
        setIndiceArrastrado(destino);
      }
    }

    function alSoltar() {
      limpiar();
    }

    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape" && actual.current !== null) limpiar();
    }

    window.addEventListener("pointermove", alMover, { passive: false });
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alSoltar);
    window.addEventListener("keydown", alTeclear);
    return () => {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alSoltar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [arrancar, limpiar]);

  /** Se engancha al `onPointerDown` de la manija del bloque. */
  const alPresionar = useCallback((e: React.PointerEvent, indice: number) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;

    const esTactil = e.pointerType !== "mouse";
    const p: Pendiente = {
      indice,
      xInicial: e.clientX,
      yInicial: e.clientY,
      temporizador: null,
      esTactil,
    };

    if (esTactil) {
      p.temporizador = window.setTimeout(() => {
        if (pendiente.current === p) arrancar(p.indice);
      }, RETARDO_TOUCH);
    }
    pendiente.current = p;
  }, [arrancar]);

  return { indiceArrastrado, alPresionar };
}
