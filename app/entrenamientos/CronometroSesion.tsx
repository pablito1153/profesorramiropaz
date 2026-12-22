"use client";

import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { useAhora } from "@/hooks/useAhora";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { useConfirm } from "@/components/useConfirm";
import {
  formatearDuracion,
  pausarCronometro,
  reanudarCronometro,
  segundosDelCronometro,
  type CronometroSesion as Cronometro,
} from "@/lib/cronometro-sesion";

const BOTON_ICONO =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-body transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light";

/**
 * Cuánto tardó el alumno en el día. Arranca a mano con "Empezar", se puede
 * pausar (el descanso largo, un llamado) y reiniciar. Guarda el instante de
 * inicio (no un contador): sigue bien si recarga, cambia de pestaña o bloquea
 * el celular, y la pausa también se recuerda. Va adentro del <form>: su input
 * oculto manda la duración vigente al terminar (en pausa, la que quedó
 * congelada); sin "Empezar" no manda nada y la sesión se guarda sin duración.
 *
 * `cronometro` es null hasta que se empieza. Reiniciar vuelve a ese estado.
 */
export function CronometroSesion({
  cronometro,
  onCambiar,
  enCabecera = false,
}: {
  cronometro: Cronometro | null;
  onCambiar: (cronometro: Cronometro | null) => void;
  /** Mientras entrena: sólo el tiempo, y tocarlo pausa o sigue. */
  enCabecera?: boolean;
}) {
  const enPausa = cronometro?.pausadoMs != null;
  // En pausa no hace falta repintar cada segundo: el valor está congelado.
  const [ahora, refrescar] = useAhora(cronometro !== null && !enPausa, 1000);
  const { confirm, dialog } = useConfirm();

  if (cronometro === null) {
    return (
      <button
        type="button"
        // Date.now() en el manejador del toque, nunca durante el render.
        onClick={() => onCambiar({ inicioMs: Date.now(), pausadoMs: null })}
        className={
          enCabecera
            ? "corte corte-verde mr-1.5 flex h-11 items-center gap-2 px-3.5 font-bold text-emerald-300"
            : "corte mx-2 flex min-h-16 items-center justify-center gap-3 font-display text-3xl uppercase leading-none text-ink"
        }
      >
        <Play className={enCabecera ? "h-4 w-4 fill-current" : "h-6 w-6"} />
        {enCabecera ? "Empezar" : "Empezar entrenamiento"}
      </button>
    );
  }

  const segundos = segundosDelCronometro(cronometro, ahora);

  function alternarPausa() {
    if (cronometro === null) return;
    const t = Date.now();
    onCambiar(enPausa ? reanudarCronometro(cronometro, t) : pausarCronometro(cronometro, t));
    // Al reanudar, `ahora` quedó viejo (no corría): se toma la hora de este toque
    // para que no parpadee un instante en 0:00 hasta el próximo tick.
    refrescar();
  }

  async function reiniciar() {
    const quiere = await confirm({
      title: "¿Reiniciar el cronómetro?",
      description: "Vuelve a cero y la sesión se guarda sin duración hasta que lo empieces de nuevo. Lo que cargaste no se borra.",
      confirmLabel: "Reiniciar",
    });
    if (quiere) onCambiar(null);
  }

  if (enCabecera) {
    return (
      <button
        type="button"
        onClick={alternarPausa}
        aria-label={`${formatearDuracion(segundos)}. ${enPausa ? "Seguir" : "Pausar"} el cronómetro`}
        className={`corte mr-1.5 flex h-11 items-center gap-2 px-3.5 font-bold tabular-nums ${enPausa ? "corte-tenue text-muted" : "corte-verde text-emerald-300"}`}
      >
        {enPausa ? <Pause className="h-4 w-4" /> : <Timer className="h-5 w-5" />}
        {formatearDuracion(segundos)}
        <input type="hidden" name="duracionSegundos" value={segundos} />
      </button>
    );
  }

  return (
    <>
      <div
        role="timer"
        aria-label="Tiempo de entrenamiento"
        className="flex items-center justify-between gap-2 rounded-full border border-surface-high bg-surface py-1.5 pl-5 pr-1.5 text-ink"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Timer className="h-4 w-4 shrink-0 text-blue-light" />
          <span className="text-xs font-bold uppercase tracking-wide text-muted">{enPausa ? "En pausa" : "Entrenando"}</span>
          <span className={`font-extrabold tabular-nums ${enPausa ? "text-muted" : ""}`}>{formatearDuracion(segundos)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={alternarPausa}
            aria-label={enPausa ? "Reanudar cronómetro" : "Pausar cronómetro"}
            className={BOTON_ICONO}
          >
            {enPausa ? <Play className="h-4 w-4 text-blue-light" /> : <Pause className="h-4 w-4" />}
          </button>
          <button type="button" onClick={reiniciar} aria-label="Reiniciar cronómetro" className={BOTON_ICONO}>
            <RotateCcw className="h-4 w-4" />
          </button>
        </span>
        <input type="hidden" name="duracionSegundos" value={segundos} />
      </div>
      {/* Por portal: el día vive adentro de un contenedor animado con transform, que desplazaría el `fixed` del diálogo. */}
      <PortalCuerpo>{dialog}</PortalCuerpo>
    </>
  );
}
