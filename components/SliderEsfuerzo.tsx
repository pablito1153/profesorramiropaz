"use client";

import { useRef, useState } from "react";
import { CARA_RPE, DESCRIPCION_RPE } from "@/lib/rpe";

const VALOR_MINIMO = 1;
const VALOR_MAXIMO = 10;
const VALOR_MEDIO = 5;

/**
 * 1..10 -> 0..100, con VALOR_MEDIO clavado exacto al 50% del track. La
 * escala tiene 10 valores (par), así que ninguno cae ahí por matemática
 * pura con un mapeo lineal simple — por eso el tramo 1-5 y el tramo 5-10 se
 * reparten cada uno la mitad del ancho, aunque tengan distinta cantidad de
 * pasos (4 contra 5).
 */
function posicionDesdeValor(valor: number): number {
  if (valor <= VALOR_MEDIO) {
    return ((valor - VALOR_MINIMO) / (VALOR_MEDIO - VALOR_MINIMO)) * 50;
  }
  return 50 + ((valor - VALOR_MEDIO) / (VALOR_MAXIMO - VALOR_MEDIO)) * 50;
}

function valorDesdeFraccion(fraccion: number): number {
  const pct = Math.min(1, Math.max(0, fraccion)) * 100;
  const crudo =
    pct <= 50
      ? VALOR_MINIMO + (pct / 50) * (VALOR_MEDIO - VALOR_MINIMO)
      : VALOR_MEDIO + ((pct - 50) / 50) * (VALOR_MAXIMO - VALOR_MEDIO);
  return Math.min(VALOR_MAXIMO, Math.max(VALOR_MINIMO, Math.round(crudo)));
}

/**
 * Slider de esfuerzo percibido (1 a 10) a medida, no el `<input
 * type="range">` nativo: el navegador solo sabe posicionar el thumb de
 * forma lineal según min/max, y con una escala de 10 valores el 5 (el
 * default) quedaba a 44% del track, no al medio. Este componente fuerza el
 * 5 al 50% exacto sin sacrificar el 10 como valor máximo. Quien lo usa
 * sigue mandando `valor`/`onChange` como si fuera un input controlado
 * cualquiera; la posición del thumb es puramente visual.
 */
export function SliderEsfuerzo({
  id,
  valor,
  onChange,
}: {
  id: string;
  /** null = sin marcar: la barra se ve vacía y sin manija hasta el primer toque. */
  valor: number | null;
  onChange: (valor: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [arrastrando, setArrastrando] = useState(false);

  function valorDesdeEvento(e: { clientX: number }): number {
    const rect = trackRef.current!.getBoundingClientRect();
    return valorDesdeFraccion((e.clientX - rect.left) / rect.width);
  }

  function alPresionar(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastrando(true);
    onChange(valorDesdeEvento(e));
  }

  function alMover(e: React.PointerEvent<HTMLDivElement>) {
    if (!arrastrando) return;
    onChange(valorDesdeEvento(e));
  }

  function alSoltar(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setArrastrando(false);
  }

  function alTeclear(e: React.KeyboardEvent) {
    // Sin marcar, la primera flecha arranca desde el medio.
    const actual = valor ?? VALOR_MEDIO;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      onChange(valor === null ? VALOR_MEDIO : Math.min(VALOR_MAXIMO, actual + 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      onChange(valor === null ? VALOR_MEDIO : Math.max(VALOR_MINIMO, actual - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      onChange(VALOR_MINIMO);
    } else if (e.key === "End") {
      e.preventDefault();
      onChange(VALOR_MAXIMO);
    }
  }

  const posicion = posicionDesdeValor(valor ?? VALOR_MEDIO);

  return (
    <div
      ref={trackRef}
      onPointerDown={alPresionar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
      className="relative mx-3 h-14 touch-none select-none [container-type:inline-size]"
    >
      {/* La barra se llena hasta el nivel elegido, con su color; abajo, los números para tocar. */}
      <span aria-hidden="true" className="absolute -inset-x-3 top-2.5 h-3 overflow-hidden rounded-full bg-ink/15">
        {valor !== null && (
          <span
            style={{ width: `calc(0.75rem + ${posicion}cqw)`, background: CARA_RPE[valor].color }}
            className={`block h-full rounded-full ${arrastrando ? "" : "transition-[width,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"}`}
          />
        )}
      </span>
      {Array.from({ length: VALOR_MAXIMO }, (_, i) => i + 1).map((n) => (
        <span
          key={n}
          aria-hidden="true"
          style={{ left: `${posicionDesdeValor(n)}%` }}
          className={`absolute bottom-0 -translate-x-1/2 text-base tabular-nums leading-none ${n === valor ? "font-bold text-ink" : "text-muted"}`}
        >
          {n}
        </span>
      ))}
      <div
        id={id}
        role="slider"
        tabIndex={0}
        aria-valuemin={VALOR_MINIMO}
        aria-valuemax={VALOR_MAXIMO}
        aria-valuenow={valor ?? undefined}
        aria-valuetext={valor === null ? "Sin marcar" : `${valor}, ${DESCRIPCION_RPE[valor]}`}
        aria-label="Esfuerzo percibido"
        onKeyDown={alTeclear}
        // `cqw` mide el ancho del track (el contenedor de consulta de arriba),
        // así toda la posición vive en `transform` sin crear una caja ancha
        // invisible ni recalcular layout mediante `left`.
        style={{ transform: `translate3d(calc(${posicion}cqw - 50%), 0, 0)` }}
        className={`absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ink ${valor === null ? "opacity-0 focus-visible:opacity-60" : ""} ${
          arrastrando ? "" : "transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
        }`}
      >
        {/* La manija: crece apenas mientras se arrastra. */}
        <span className={`h-7 w-7 rounded-full bg-ink shadow-[0_2px_8px_#000] transition-transform duration-150 ${arrastrando ? "scale-115" : ""}`} />
      </div>
    </div>
  );
}
