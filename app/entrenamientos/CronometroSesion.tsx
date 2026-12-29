"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useAhora } from "@/hooks/useAhora";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { useConfirm } from "@/components/useConfirm";
import { Franjas } from "@/components/ritmo/Franjas";
import {
  formatearDuracion,
  pausarCronometro,
  reanudarCronometro,
  segundosDelCronometro,
  type CronometroSesion as Cronometro,
} from "@/lib/cronometro-sesion";

const BOTON_ICONO =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-ink/10 text-ink outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ink";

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
  hechos,
  total,
  onCambiar,
}: {
  cronometro: Cronometro | null;
  /** Cuántos ejercicios lleva terminados, para las franjas que van con el tiempo. */
  hechos: number;
  total: number;
  onCambiar: (cronometro: Cronometro | null) => void;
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
        // Verde (el mismo de las series hechas): sin él se perdía y muchos no lo tocaban.
        className="fondo-hecho con-brillo flex min-h-16 items-center justify-center gap-3 rounded-xl px-4 font-display text-[1.75rem] leading-none outline-none transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-ink active:scale-[0.98]"
      >
        <Play className="h-5 w-5 fill-current" />
        Empezar entrenamiento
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

  return (
    <>
      <div
        role="timer"
        aria-label="Tiempo de entrenamiento"
        // Queda a la vista mientras se baja por los ejercicios.
        className="sticky top-[calc(0.5rem+env(safe-area-inset-top))] z-30 flex items-center gap-3 rounded-[14px] border border-ink/10 bg-surface-high py-2 pl-3.5 pr-2 text-ink shadow-[0_12px_28px_-14px_#000]"
      >
        <span className={`min-w-16 font-display text-4xl leading-none tabular-nums ${enPausa ? "text-muted" : ""}`}>{formatearDuracion(segundos)}</span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="truncate text-sm leading-none text-body">{enPausa ? "En pausa" : `${hechos} de ${total} ejercicios`}</span>
          <Franjas total={total} hechas={hechos} />
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={alternarPausa}
            aria-label={enPausa ? "Reanudar cronómetro" : "Pausar cronómetro"}
            className={BOTON_ICONO}
          >
            {enPausa ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
          </button>
          <button type="button" onClick={reiniciar} aria-label="Reiniciar cronómetro" className={BOTON_ICONO}>
            <RotateCcw className="h-5 w-5" />
          </button>
        </span>
        <input type="hidden" name="duracionSegundos" value={segundos} />
      </div>
      {/* Por portal: el día vive adentro de un contenedor animado con transform, que desplazaría el `fixed` del diálogo. */}
      <PortalCuerpo>{dialog}</PortalCuerpo>
    </>
  );
}
