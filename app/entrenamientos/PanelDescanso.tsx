"use client";

import { useEffect, useRef } from "react";
import { FastForward, Minus, Plus } from "lucide-react";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { DESCANSO_MAX, DESCANSO_MIN, PASO_DESCANSO } from "@/lib/descanso";
import { vibrar } from "@/lib/haptics";
import { fraccionRestante, tonoDelReloj } from "@/lib/reloj-visual";
import { pitido } from "@/lib/sonido";
import { useAhora } from "@/hooks/useAhora";
import { useWakeLock } from "@/hooks/useWakeLock";
import { DigitosReloj } from "@/components/reloj/DigitosReloj";

/** Un descanso en curso: termina en `fin` (un instante, ms) y dura `duracion` segundos. */
export type Descanso = { fin: number; duracion: number };

// En pantallas bajas se achica: ahí el lugar es para la serie.
const BOTON =
  "flex h-13 w-13 [@media(max-height:700px)]:h-11 [@media(max-height:700px)]:w-11 shrink-0 flex-col items-center justify-center rounded-full bg-night/45 text-ink outline-none transition-[background-color,transform] duration-150 active:scale-[0.94] active:bg-night/70 focus-visible:ring-2 focus-visible:ring-ink";

/**
 * El descanso entre series. Arranca solo al marcar una serie, y el tiempo es la
 * franja misma: una banda roja con la diagonal del logo que se va vaciando y
 * termina en verde. Cuenta hacia un instante, no un contador que se decrementa:
 * no se atrasa con la pantalla bloqueada ni en otra pestaña. Avisa con pitido y
 * vibración, y mantiene la pantalla encendida; todo eso es si se puede.
 *
 * −15 / +15 ajustan sólo este descanso: el de cada ejercicio lo define el profe.
 */
export function PanelDescanso({
  descanso: { fin, duracion },
  onCambiar,
  onCerrar,
}: {
  descanso: Descanso;
  onCambiar: (descanso: Descanso) => void;
  /** Estable entre renders: el cierre automático depende de ella. */
  onCerrar: () => void;
}) {
  const [ahora] = useAhora(true, 250);
  const restante = Math.max(0, fin - ahora);
  const segundos = Math.ceil(restante / 1000);
  const terminado = restante === 0;
  useWakeLock(!terminado);

  // Aviso al terminar, una sola vez; los últimos 3 segundos con un pitido corto.
  const previo = useRef(segundos);
  useEffect(() => {
    const antes = previo.current;
    previo.current = segundos;
    if (segundos === antes) return;
    if (segundos === 0 && antes > 0) {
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
    const nueva = Math.min(DESCANSO_MAX, Math.max(DESCANSO_MIN, duracion + delta));
    // Se corre lo mismo que cambió la duración, sin quedar en negativo.
    onCambiar({ duracion: nueva, fin: Math.max(Date.now() + 1000, fin + (nueva - duracion) * 1000) });
  }

  const tono = tonoDelReloj({ fase: terminado ? "terminado" : "corriendo", pausado: false, segundosRestantes: segundos });
  const lleno = terminado ? 1 : fraccionRestante(restante, duracion * 1000);

  return (
    <div
      role="timer"
      aria-label={terminado ? "Descanso terminado" : `Descanso: faltan ${formatearReloj(restante)}`}
      data-tono={tono}
      className="descanso relative isolate flex items-center gap-3 overflow-hidden rounded-2xl p-2 pl-4 [@media(max-height:700px)]:py-1"
    >
      <span aria-hidden="true" className="descanso-banda" style={{ transform: `translate3d(${(lleno - 1) * 100}%, 0, 0)` }} />
      <span className="flex min-w-0 flex-1 flex-col [@media(max-height:700px)]:flex-row-reverse [@media(max-height:700px)]:items-center [@media(max-height:700px)]:justify-end [@media(max-height:700px)]:gap-3">
        <span className="text-sm font-bold text-ink">{terminado ? "¡A la próxima!" : "Descansá"}</span>
        <DigitosReloj texto={formatearReloj(restante)} className="text-5xl text-ink [@media(max-height:700px)]:text-4xl" />
      </span>
      {/* El lector de pantalla avisa al terminar, no cada segundo. */}
      <span role="status" className="sr-only">
        {terminado ? "Terminó el descanso" : ""}
      </span>
      {!terminado && (
        <span className="flex gap-1.5">
          <button type="button" onClick={() => ajustar(-PASO_DESCANSO)} aria-label="Restar 15 segundos al descanso" className={BOTON}>
            <Minus className="h-4 w-4" strokeWidth={3} />
            <span className="text-sm font-bold leading-tight">{PASO_DESCANSO}</span>
          </button>
          <button type="button" onClick={() => ajustar(PASO_DESCANSO)} aria-label="Sumar 15 segundos al descanso" className={BOTON}>
            <Plus className="h-4 w-4" strokeWidth={3} />
            <span className="text-sm font-bold leading-tight">{PASO_DESCANSO}</span>
          </button>
          <button type="button" onClick={onCerrar} aria-label="Saltar el descanso" className={BOTON}>
            <FastForward className="h-5 w-5 fill-current" />
          </button>
        </span>
      )}
    </div>
  );
}
