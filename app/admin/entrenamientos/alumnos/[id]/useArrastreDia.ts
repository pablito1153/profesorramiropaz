"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const UMBRAL_MOUSE = 6; // px antes de considerar que es un arrastre y no un click
const RETARDO_TOUCH = 220; // ms de presión sostenida para arrancar en pantalla táctil
const MARGEN_AUTOSCROLL = 90;
const VELOCIDAD_AUTOSCROLL = 14;

/** La copia del día que sigue al cursor mientras lo arrastrás. */
export type Fantasma = {
  diaId: string;
  ancho: number;
  alto: number;
  offsetX: number;
  offsetY: number;
  x: number;
  y: number;
};

type Destino = { semana: number; posicion: number };

function mismoDestino(a: Destino | null, b: Destino | null): boolean {
  return a === b || Boolean(a && b && a.semana === b.semana && a.posicion === b.posicion);
}

/**
 * Índice donde caería el día dentro de una semana. La grilla es de 5 columnas
 * y casi siempre una sola fila, pero se compara contra el borde inferior de
 * cada casillero para que siga funcionando si alguna vez se parte en dos filas.
 */
function posicionEnSemana(semanaEl: HTMLElement, x: number, y: number): number {
  const slots = Array.from(semanaEl.querySelectorAll<HTMLElement>('[data-zona="dia"]'));
  for (const slot of slots) {
    const rect = slot.getBoundingClientRect();
    if (y < rect.bottom && x < rect.left + rect.width / 2) return Number(slot.dataset.indice);
  }
  return slots.length;
}

function resolverDestino(x: number, y: number): Destino | null {
  // elementsFromPoint devuelve la pila completa del más interno hacia afuera,
  // así que alcanza con mirar el atributo de cada uno hasta dar con la semana.
  for (const el of document.elementsFromPoint(x, y)) {
    if (!(el instanceof HTMLElement)) continue;
    if (el.dataset.zona !== "semana") continue;
    return { semana: Number(el.dataset.semana), posicion: posicionEnSemana(el, x, y) };
  }
  return null;
}

type Pendiente = {
  diaId: string;
  elemento: HTMLElement;
  xInicial: number;
  yInicial: number;
  temporizador: number | null;
  esTactil: boolean;
};

/**
 * Arrastre de los días del selector semana → día. Mismo gesto que los dos
 * arrastres del constructor (umbral de 6px con mouse, presión sostenida en
 * táctil, Escape para cancelar), pero el destino cruza contenedores: un día
 * puede caer en cualquier semana, no sólo en la suya.
 *
 * El hook no sabe nada de las reglas del dominio — ni del tope de días por
 * semana ni de qué semanas existen. Sólo avisa a dónde apunta el cursor vía
 * `onPreview`, y quien lo usa decide si mueve el día o no: si devuelve false,
 * el destino se marca como inválido en pantalla.
 */
export function useArrastreDia({
  onPreview,
  onSoltar,
  onCancelar,
}: {
  /** Reubicá el día en tu estado local. Devolvé false si ese destino no se acepta. */
  onPreview: (diaId: string, semana: number, posicion: number) => boolean;
  onSoltar: (diaId: string) => void;
  onCancelar: () => void;
}) {
  const [fantasma, setFantasma] = useState<Fantasma | null>(null);
  const [destinoInvalido, setDestinoInvalido] = useState(false);
  const pendiente = useRef<Pendiente | null>(null);
  const activo = useRef<Fantasma | null>(null);
  const fantasmaRef = useRef<HTMLDivElement>(null);
  const ultimoDestino = useRef<Destino | null>(null);
  const callbacks = useRef({ onPreview, onSoltar, onCancelar });

  useEffect(() => {
    callbacks.current = { onPreview, onSoltar, onCancelar };
  }, [onPreview, onSoltar, onCancelar]);

  const limpiar = useCallback(() => {
    if (pendiente.current?.temporizador) window.clearTimeout(pendiente.current.temporizador);
    pendiente.current = null;
    activo.current = null;
    ultimoDestino.current = null;
    setFantasma(null);
    setDestinoInvalido(false);
    document.body.style.removeProperty("user-select");
    document.body.style.removeProperty("cursor");
  }, []);

  const arrancar = useCallback((p: Pendiente, x: number, y: number) => {
    const rect = p.elemento.getBoundingClientRect();
    const nuevo: Fantasma = {
      diaId: p.diaId,
      ancho: rect.width,
      alto: rect.height,
      offsetX: p.xInicial - rect.left,
      offsetY: p.yInicial - rect.top,
      x,
      y,
    };
    activo.current = nuevo;
    setFantasma(nuevo);
    document.body.style.setProperty("user-select", "none");
    document.body.style.setProperty("cursor", "grabbing");
  }, []);

  const arrastrando = fantasma !== null;

  const posicionarFantasma = useCallback((a: Fantasma) => {
    if (!fantasmaRef.current) return;
    fantasmaRef.current.style.transform = `translate3d(${a.x - a.offsetX}px, ${a.y - a.offsetY}px, 0)`;
  }, []);

  const previsualizarDestino = useCallback((a: Fantasma, x: number, y: number) => {
    const destino = resolverDestino(x, y);
    if (!destino || mismoDestino(destino, ultimoDestino.current)) return;
    ultimoDestino.current = destino;
    setDestinoInvalido(!callbacks.current.onPreview(a.diaId, destino.semana, destino.posicion));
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
        previsualizarDestino(a, a.x, a.y);
      }
      cuadro = requestAnimationFrame(paso);
    }
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [arrastrando, previsualizarDestino]);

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

      const siguiente: Fantasma = { ...a, x: e.clientX, y: e.clientY };
      activo.current = siguiente;
      posicionarFantasma(siguiente);

      // Sin semana bajo el cursor (los espacios entre contenedores) el día se
      // queda donde está, sin marcar nada: no es un destino rechazado, es que
      // todavía no hay destino.
      previsualizarDestino(siguiente, e.clientX, e.clientY);
    }

    function alSoltarPuntero() {
      const a = activo.current;
      if (a) {
        callbacks.current.onSoltar(a.diaId);
        // Sin esto, el pointerup dispara un click sobre el día que quedó bajo
        // el cursor y lo abre en el constructor — perdiendo, si los había,
        // los cambios sin guardar del día que estabas editando.
        //
        // El listener se saca sí o sí en el próximo tick y no sólo con `once`:
        // si el arrastre terminó fuera de cualquier elemento clickeable no
        // llega ningún click, y un `once` colgado se comería el próximo click
        // de verdad del usuario. El click nace del mismo pointerup, así que
        // siempre llega antes que el timeout.
        const tragarClick = (e: MouseEvent) => e.stopPropagation();
        window.addEventListener("click", tragarClick, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener("click", tragarClick, { capture: true }), 0);
      }
      limpiar();
    }

    function alCancelar() {
      if (activo.current) callbacks.current.onCancelar();
      limpiar();
    }

    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape" && activo.current) alCancelar();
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
  }, [arrancar, limpiar, posicionarFantasma, previsualizarDestino]);

  /** Se engancha al `onPointerDown` del casillero del día. */
  const alPresionar = useCallback(
    (e: React.PointerEvent, diaId: string) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // Los botoncitos de borrar y reabrir de las esquinas no arrastran.
      if ((e.target as HTMLElement).closest("button[data-sin-arrastre]")) return;

      const esTactil = e.pointerType !== "mouse";
      const p: Pendiente = {
        diaId,
        elemento: e.currentTarget as HTMLElement,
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

  return { fantasma, fantasmaRef, destinoInvalido, alPresionar };
}
