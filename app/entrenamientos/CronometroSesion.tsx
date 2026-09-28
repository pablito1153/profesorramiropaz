"use client";

import { Play, Timer } from "lucide-react";
import { useAhora } from "@/hooks/useAhora";
import { formatearDuracion, segundosTranscurridos } from "@/lib/cronometro-sesion";

/**
 * Cuánto tardó el alumno en el día. Arranca a mano con "Empezar" y guarda el
 * instante de inicio (no un contador): sigue bien si recarga, cambia de
 * pestaña o bloquea el celular. Va adentro del <form>: su input oculto manda
 * la duración vigente al terminar; sin "Empezar" no manda nada y la sesión se
 * guarda sin duración.
 */
export function CronometroSesion({
  inicioMs,
  onEmpezar,
}: {
  inicioMs: number | null;
  onEmpezar: (inicioMs: number) => void;
}) {
  const [ahora] = useAhora(inicioMs !== null, 1000);

  if (inicioMs === null) {
    return (
      <button
        type="button"
        // Date.now() en el manejador del toque, nunca durante el render.
        onClick={() => onEmpezar(Date.now())}
        className="flex items-center justify-center gap-2 rounded-full border border-surface-high bg-surface py-3 text-sm font-bold text-ink transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
      >
        <Play className="h-4 w-4 text-blue-light" />
        Empezar entrenamiento
      </button>
    );
  }

  const segundos = segundosTranscurridos(inicioMs, ahora);

  return (
    <div
      role="timer"
      aria-label="Tiempo de entrenamiento"
      className="flex items-center justify-center gap-2 rounded-full border border-surface-high bg-surface py-3 text-ink"
    >
      <Timer className="h-4 w-4 text-blue-light" />
      <span className="text-xs font-bold uppercase tracking-wide text-muted">Entrenando</span>
      <span className="font-extrabold tabular-nums">{formatearDuracion(segundos)}</span>
      <input type="hidden" name="duracionSegundos" value={segundos} />
    </div>
  );
}
