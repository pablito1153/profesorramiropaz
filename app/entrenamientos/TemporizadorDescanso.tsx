"use client";

import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Minus, Plus, Timer, X } from "lucide-react";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { vibrar } from "@/lib/haptics";
import { pitido } from "@/lib/sonido";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { useAhora } from "@/hooks/useAhora";
import { useWakeLock } from "@/hooks/useWakeLock";

export const DESCANSO_POR_DEFECTO = 90;
export const DESCANSO_MIN = 15;
export const DESCANSO_MAX = 600;
const PASO = 15;

const RADIO = 18;
const PERIMETRO = 2 * Math.PI * RADIO;

/**
 * Descanso entre series: una píldora flotante que arranca sola cuando el
 * alumno marca una serie como hecha (tocando su número). Cuenta para atrás
 * desde `fin` (un instante, no un contador que se decrementa: no se atrasa con
 * la pantalla bloqueada ni en otra pestaña), mantiene la pantalla encendida y
 * avisa con pitido y vibración al terminar. Todo eso es opcional: sin soporte,
 * el reloj igual marca bien.
 *
 * −15 / +15 ajustan el descanso EN CURSO y también el que se usa la próxima
 * vez (`onCambiarDuracion`, que el padre recuerda en el celular).
 */
export function TemporizadorDescanso({
  fin,
  duracion,
  onCambiarFin,
  onCambiarDuracion,
  onCerrar,
}: {
  fin: number;
  duracion: number;
  onCambiarFin: (fin: number) => void;
  onCambiarDuracion: (segundos: number) => void;
  onCerrar: () => void;
}) {
  const [ahora] = useAhora(true, 250);
  const restante = fin - ahora;
  const terminado = restante <= 0;
  useWakeLock(!terminado);
  const reducirMovimiento = useReducedMotion();

  // Aviso al terminar, una sola vez; los últimos 3 segundos con un pitido corto.
  const segundos = Math.ceil(restante / 1000);
  const previo = useRef(segundos);
  useEffect(() => {
    const antes = previo.current;
    previo.current = segundos;
    if (segundos === antes) return;
    if (segundos <= 0 && antes > 0) {
      pitido(988, 350);
      vibrar([100, 50, 100]);
    } else if (segundos >= 1 && segundos <= 3) {
      pitido(660, 70, 0.18);
    }
  }, [segundos]);

  // Ya terminado, se va solo a los pocos segundos.
  useEffect(() => {
    if (!terminado) return;
    const id = window.setTimeout(onCerrar, 4000);
    return () => window.clearTimeout(id);
  }, [terminado, onCerrar]);

  function ajustar(delta: number) {
    const nuevaDuracion = Math.min(DESCANSO_MAX, Math.max(DESCANSO_MIN, duracion + delta));
    onCambiarDuracion(nuevaDuracion);
    // El descanso en curso se corre lo mismo, sin quedar en negativo.
    onCambiarFin(Math.max(Date.now() + 1000, fin + (nuevaDuracion - duracion) * 1000));
  }

  const progreso = terminado ? 1 : 1 - restante / (duracion * 1000);

  return (
    <motion.div
      role="timer"
      aria-live="polite"
      aria-label={terminado ? "Descanso terminado" : `Descanso: faltan ${formatearReloj(restante)}`}
      initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 24 }}
      transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
      // Arriba del dock del celular (que vive abajo de todo); en desktop, abajo a la derecha.
      className="fixed inset-x-4 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-full border border-surface-high bg-surface/95 p-2 pr-2.5 shadow-[0_18px_40px_-16px_rgb(0_0_0_/_0.8)] backdrop-blur lg:inset-x-auto lg:bottom-6 lg:right-6"
    >
      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
        <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="22" cy="22" r={RADIO} fill="none" stroke="var(--color-surface-high)" strokeWidth={4} />
          <circle
            cx="22"
            cy="22"
            r={RADIO}
            fill="none"
            stroke={terminado ? "#10b981" : "var(--color-blue-light)"}
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={PERIMETRO}
            strokeDashoffset={PERIMETRO * (1 - progreso)}
            style={{ transition: "stroke-dashoffset 250ms linear" }}
          />
        </svg>
        <Timer className={`h-4 w-4 ${terminado ? "text-emerald-500" : "text-blue-light"}`} />
      </span>

      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[0.6875rem] font-bold uppercase tracking-wide text-muted">
          {terminado ? "¡A la próxima serie!" : "Descanso"}
        </span>
        <span className={`font-display text-3xl leading-none tabular-nums ${terminado ? "text-emerald-500" : "text-ink"}`}>
          {formatearReloj(restante)}
        </span>
      </span>

      {!terminado && (
        <>
          <button
            type="button"
            onClick={() => ajustar(-PASO)}
            aria-label="Restar 15 segundos al descanso"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-transform active:scale-95"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => ajustar(PASO)}
            aria-label="Sumar 15 segundos al descanso"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4" />
          </button>
        </>
      )}
      <button
        type="button"
        onClick={onCerrar}
        aria-label={terminado ? "Cerrar" : "Saltar el descanso"}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}
