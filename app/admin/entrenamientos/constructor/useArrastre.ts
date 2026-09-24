"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EjercicioBorrador } from "./tipos";

/** Dónde caería la tarjeta si se soltara ahora mismo. */
export type Destino =
  | { tipo: "posicion"; bloque: number; indice: number }
  | { tipo: "nuevo-bloque" }
  | { tipo: "cancelar" };

export type Arrastre = {
  /** "cajon" = ejercicio nuevo que se está por agregar; "rutina" = uno que ya estaba y se reubica. */
  origen: "cajon" | "rutina";
  ejercicio: EjercicioBorrador;
  /** Bloque/índice de donde salió, para poder sacarlo de la vista previa. */
  desde: { bloque: number; indice: number } | null;
  ancho: number;
  alto: number;
  offsetX: number;
  offsetY: number;
  x: number;
  y: number;
  destino: Destino | null;
};

const UMBRAL_MOUSE = 6; // px antes de considerar que es un arrastre y no un click
const RETARDO_TOUCH = 220; // ms de presión sostenida para arrancar en pantalla táctil
const MARGEN_AUTOSCROLL = 90;
const VELOCIDAD_AUTOSCROLL = 14;

/**
 * Índice de inserción dentro de un bloque, en coordenadas de la lista *sin*
 * el hueco. Descontar el alto del hueco a los slots que quedaron debajo de él
 * es lo que evita que el gesto oscile: si midiéramos la posición real, el
 * propio hueco correría la tarjeta que está bajo el cursor y el destino
 * saltaría de ida y vuelta.
 */
function indiceEnBloque(bloqueEl: HTMLElement, y: number, altoHueco: number): number {
  const slots = Array.from(bloqueEl.querySelectorAll<HTMLElement>('[data-zona="slot"]'));
  const huecoEl = bloqueEl.querySelector<HTMLElement>('[data-zona="hueco"]');
  const topHueco = huecoEl ? huecoEl.getBoundingClientRect().top : Number.POSITIVE_INFINITY;

  for (const slot of slots) {
    const rect = slot.getBoundingClientRect();
    const top = rect.top > topHueco ? rect.top - altoHueco : rect.top;
    if (y < top + rect.height / 2) return Number(slot.dataset.indice);
  }
  return slots.length;
}

function resolverDestino(x: number, y: number, altoHueco: number): Destino | null {
  // elementsFromPoint devuelve la pila completa (del más interno hacia
  // afuera), así que alcanza con mirar el atributo de cada uno.
  for (const el of document.elementsFromPoint(x, y)) {
    if (!(el instanceof HTMLElement)) continue;
    const zona = el.dataset.zona;
    if (!zona) continue;
    if (zona === "cajon") return { tipo: "cancelar" };
    if (zona === "fin") return { tipo: "nuevo-bloque" };
    if (zona === "bloque") {
      return { tipo: "posicion", bloque: Number(el.dataset.bloque), indice: indiceEnBloque(el, y, altoHueco) };
    }
  }
  return null;
}

function mismoDestino(a: Destino | null, b: Destino | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.tipo !== b.tipo) return false;
  if (a.tipo !== "posicion" || b.tipo !== "posicion") return true;
  return a.bloque === b.bloque && a.indice === b.indice;
}

type Pendiente = {
  origen: "cajon" | "rutina";
  ejercicio: EjercicioBorrador;
  desde: { bloque: number; indice: number } | null;
  elemento: HTMLElement;
  xInicial: number;
  yInicial: number;
  temporizador: number | null;
  esTactil: boolean;
};

export function useArrastre(onSoltar: (arrastre: Arrastre, destino: Destino | null) => void) {
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const pendiente = useRef<Pendiente | null>(null);
  const activo = useRef<Arrastre | null>(null);
  const fantasmaRef = useRef<HTMLDivElement>(null);
  const alSoltar = useRef(onSoltar);

  useEffect(() => {
    alSoltar.current = onSoltar;
  }, [onSoltar]);

  const limpiar = useCallback(() => {
    if (pendiente.current?.temporizador) window.clearTimeout(pendiente.current.temporizador);
    pendiente.current = null;
    activo.current = null;
    setArrastre(null);
    document.body.style.removeProperty("user-select");
    document.body.style.removeProperty("cursor");
  }, []);

  const arrancar = useCallback((p: Pendiente, x: number, y: number) => {
    const rect = p.elemento.getBoundingClientRect();
    const nuevo: Arrastre = {
      origen: p.origen,
      ejercicio: p.ejercicio,
      desde: p.desde,
      ancho: rect.width,
      alto: rect.height,
      offsetX: p.xInicial - rect.left,
      offsetY: p.yInicial - rect.top,
      x,
      y,
      destino: resolverDestino(x, y, rect.height),
    };
    activo.current = nuevo;
    setArrastre(nuevo);
    document.body.style.setProperty("user-select", "none");
    document.body.style.setProperty("cursor", "grabbing");
  }, []);

  const arrastrando = arrastre !== null;

  const posicionarFantasma = useCallback((a: Arrastre) => {
    if (!fantasmaRef.current) return;
    fantasmaRef.current.style.transform = `translate3d(${a.x - a.offsetX}px, ${a.y - a.offsetY}px, 0)`;
  }, []);

  /** Empuja la ventana mientras el puntero se mantiene cerca de los bordes. */
  useEffect(() => {
    if (!arrastrando) return;
    let cuadro = 0;
    function paso() {
      const a = activo.current;
      if (a) {
        const desdeArriba = a.y;
        const desdeAbajo = window.innerHeight - a.y;
        if (desdeArriba < MARGEN_AUTOSCROLL) {
          window.scrollBy(0, -VELOCIDAD_AUTOSCROLL * (1 - desdeArriba / MARGEN_AUTOSCROLL));
        } else if (desdeAbajo < MARGEN_AUTOSCROLL) {
          window.scrollBy(0, VELOCIDAD_AUTOSCROLL * (1 - desdeAbajo / MARGEN_AUTOSCROLL));
        }
        const destino = resolverDestino(a.x, a.y, a.alto) ?? a.destino;
        if (!mismoDestino(a.destino, destino)) {
          const siguiente = { ...a, destino };
          activo.current = siguiente;
          setArrastre(siguiente);
        }
      }
      cuadro = requestAnimationFrame(paso);
    }
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [arrastrando]);

  useEffect(() => {
    function alMover(e: PointerEvent) {
      const p = pendiente.current;
      if (p && !activo.current) {
        const dist = Math.hypot(e.clientX - p.xInicial, e.clientY - p.yInicial);
        if (p.esTactil) {
          // En táctil el arrastre lo dispara la presión sostenida. Si el dedo
          // se mueve antes, es un scroll: soltamos el gesto.
          if (dist > UMBRAL_MOUSE) limpiar();
          return;
        }
        if (dist < UMBRAL_MOUSE) return;
        arrancar(p, e.clientX, e.clientY);
      }

      const a = activo.current;
      if (!a) return;
      e.preventDefault();
      const destino = resolverDestino(e.clientX, e.clientY, a.alto);
      // Sin zona bajo el cursor mantenemos el último destino válido, así el
      // hueco no parpadea al pasar por los espacios entre contenedores.
      const siguiente: Arrastre = { ...a, x: e.clientX, y: e.clientY, destino: destino ?? a.destino };
      activo.current = siguiente;
      posicionarFantasma(siguiente);
      // La posición visual se escribe directo en el nodo. React sólo vuelve a
      // renderizar cuando cambia el hueco de destino, que sí modifica la lista.
      if (!mismoDestino(a.destino, siguiente.destino)) setArrastre(siguiente);
    }

    function alSoltarPuntero() {
      const a = activo.current;
      if (a) alSoltar.current(a, a.destino);
      limpiar();
    }

    function alCancelar() {
      limpiar();
    }

    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape" && activo.current) limpiar();
    }

    window.addEventListener("pointermove", alMover, { passive: false });
    window.addEventListener("pointerup", alSoltarPuntero);
    window.addEventListener("pointercancel", alCancelar);
    window.addEventListener("keydown", alTeclear);
    return () => {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltarPuntero);
      window.removeEventListener("pointercancel", alCancelar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [arrancar, limpiar, posicionarFantasma]);

  /** Se engancha al `onPointerDown` de la tarjeta entera. */
  const alPresionar = useCallback(
    (
      e: React.PointerEvent,
      carga: {
        origen: "cajon" | "rutina";
        ejercicio: EjercicioBorrador;
        desde: { bloque: number; indice: number } | null;
      },
    ) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // Los controles internos (series, repeticiones, borrar) no arrastran.
      if ((e.target as HTMLElement).closest("input, textarea, button, select, [data-sin-arrastre]")) return;

      const elemento = e.currentTarget as HTMLElement;
      const esTactil = e.pointerType !== "mouse";
      const p: Pendiente = {
        ...carga,
        elemento,
        xInicial: e.clientX,
        yInicial: e.clientY,
        temporizador: null,
        esTactil,
      };

      if (esTactil) {
        const x = e.clientX;
        const y = e.clientY;
        p.temporizador = window.setTimeout(() => {
          if (pendiente.current === p) arrancar(p, x, y);
        }, RETARDO_TOUCH);
      }
      pendiente.current = p;
    },
    [arrancar],
  );

  return { arrastre, fantasmaRef, alPresionar, cancelar: limpiar };
}
