"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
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
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ink";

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
}: {
  cronometro: Cronometro | null;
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
        // Verde, como las series hechas: en otro color se perdía y muchos no lo tocaban.
        className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full fondo-hecho px-4 text-base font-bold outline-none transition-[filter,transform] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink [@media(hover:hover)]:hover:brightness-110"
      >
        <Play className="h-4 w-4 fill-current" />
        Empezar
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
      <div role="timer" aria-label="Tiempo de entrenamiento" className="flex shrink-0 items-center gap-2 text-ink">
        <span className={`font-display text-3xl leading-none tabular-nums ${enPausa ? "text-muted" : ""}`}>{formatearDuracion(segundos)}</span>
        {/* Reiniciar aparece recién en pausa: entrenando no se usa y ocupa lugar. */}
        {enPausa && (
          <button type="button" onClick={reiniciar} aria-label="Reiniciar cronómetro" className={BOTON_ICONO}>
            <RotateCcw className="h-5 w-5" />
          </button>
        )}
        <button
          type="button"
          onClick={alternarPausa}
          aria-label={enPausa ? "Reanudar cronómetro" : "Pausar cronómetro"}
          className={BOTON_ICONO}
        >
          {enPausa ? <Play className="h-5 w-5 fill-current" /> : <Pause className="h-5 w-5 fill-current" />}
        </button>
        <input type="hidden" name="duracionSegundos" value={segundos} />
      </div>
      {/* Por portal: el día vive adentro de un contenedor animado con transform, que desplazaría el `fixed` del diálogo. */}
      <PortalCuerpo>{dialog}</PortalCuerpo>
    </>
  );
}
