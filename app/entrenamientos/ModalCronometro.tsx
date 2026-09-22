"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Pause, Play, RotateCcw, Square, X } from "lucide-react";
import {
  CRONOMETRO_INICIAL,
  formatearReloj,
  pausar,
  reanudar,
  restanteEnSegundos,
  segundosParaCargar,
  transcurridoEnSegundos,
  type Cronometro,
} from "@/lib/cronometro";
import { vibrar } from "@/lib/haptics";
import { sonarAlarma } from "@/lib/alarma";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

const MS_ENTRE_TICKS = 200;
const RADIO = 52;
const PERIMETRO = 2 * Math.PI * RADIO;

/**
 * Mantiene la pantalla encendida mientras el cronómetro corre. Una serie de
 * plancha de dos minutos apaga la pantalla sola a la mitad, y con la pantalla
 * apagada el aviso del final no llega: el navegador congela los timers.
 *
 * Es puro extra — donde la API no existe (iOS viejo, Firefox) no pasa nada, la
 * cuenta sigue siendo correcta igual porque se mide contra `Date.now()`. El
 * lock también se suelta solo al cambiar de app, así que se vuelve a pedir al
 * volver a primer plano.
 */
function useMantenerPantallaEncendida(activo: boolean) {
  useEffect(() => {
    if (!activo || typeof navigator === "undefined" || !navigator.wakeLock) return;

    let vigente: WakeLockSentinel | null = null;
    let cancelado = false;

    async function pedir() {
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (cancelado) void lock.release();
        else vigente = lock;
      } catch {
        // Denegado o no disponible: el cronómetro funciona igual.
      }
    }

    function alVolver() {
      if (document.visibilityState === "visible") void pedir();
    }

    void pedir();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", alVolver);
      vigente?.release().catch(() => {});
    };
  }, [activo]);
}

/**
 * El cronómetro de una serie por tiempo, en un modal.
 *
 * Arranca corriendo solo: el alumno ya tocó el reloj, pedirle un segundo tap en
 * "empezar" sería tiempo suyo perdido con el ejercicio ya empezado. Cuando la
 * cuenta llega a cero avisa (vibración, alarma sonora y verde — así no hace
 * falta estar mirando el reloj para darse cuenta) y deja la duración cargada
 * en la serie. Si frena antes no pisa nada por su cuenta: ofrece cargar lo que
 * hizo.
 *
 * Sin objetivo —un ejercicio por tiempo al fallo— no hay a dónde ir hacia
 * abajo, así que cuenta para arriba desde cero hasta que el alumno frene.
 */
export function ModalCronometro({
  titulo,
  objetivoSegundos,
  onCargar,
  onCerrar,
}: {
  /** Qué se está cronometrando, ej. "Serie 2 de Plancha". */
  titulo: string;
  /** El objetivo de ESTA serie en segundos, o null si no hay (al fallo). */
  objetivoSegundos: number | null;
  onCargar: (segundos: number) => void;
  onCerrar: () => void;
}) {
  const [cronometro, setCronometro] = useState<Cronometro>(() => reanudar(CRONOMETRO_INICIAL, Date.now()));
  const [ahora, setAhora] = useState(() => Date.now());
  const [frenado, setFrenado] = useState(false);
  const botonPrincipalRef = useRef<HTMLButtonElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const transcurrido = transcurridoEnSegundos(cronometro, ahora);
  const restante = objetivoSegundos === null ? null : restanteEnSegundos(cronometro, objetivoSegundos, ahora);
  const aCargar = segundosParaCargar(objetivoSegundos, transcurrido);
  // Derivado y no un estado aparte: la cuenta terminó cuando no queda tiempo, y
  // punto. Guardarlo obligaría a sincronizarlo a mano en cada reinicio.
  const terminado = restante === 0;
  const corriendo = cronometro.arranqueMs !== null && !terminado;

  useMantenerPantallaEncendida(corriendo);

  // El intervalo sólo redibuja: el número que se muestra sale siempre de
  // comparar contra `Date.now()`, nunca de sumar ticks. Por eso un tick que no
  // corrió (pestaña en segundo plano) no atrasa el reloj, y al volver a primer
  // plano el `visibilitychange` fuerza el redibujo con la hora real.
  useEffect(() => {
    if (!corriendo) return;
    const id = setInterval(() => setAhora(Date.now()), MS_ENTRE_TICKS);
    function alVolver() {
      if (document.visibilityState === "visible") setAhora(Date.now());
    }
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [corriendo]);

  // `onCargar` la crea el llamador en cada render; guardada en una ref, el
  // efecto del final de la cuenta no se vuelve a disparar por eso.
  const onCargarRef = useRef(onCargar);
  useEffect(() => {
    onCargarRef.current = onCargar;
  }, [onCargar]);

  // Lo único que pasa al llegar a cero: avisar y dejar la duración cargada.
  // Corre una sola vez por cuenta terminada — si el alumno toca "de nuevo",
  // `terminado` vuelve a false y la próxima vez avisa igual.
  useEffect(() => {
    if (!terminado || objetivoSegundos === null) return;
    vibrar([40, 60, 40]);
    sonarAlarma();
    onCargarRef.current(objetivoSegundos);
  }, [objetivoSegundos, terminado]);

  useEffect(() => {
    botonPrincipalRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // En captura y frenando la propagación, igual que el modal de video: en
      // la vista previa del profe esta pantalla vive dentro de otro modal que
      // también cierra con Escape.
      e.stopPropagation();
      onCerrar();
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // Sólo al montar: mover el foco en cada cambio de fase se lo sacaría al
    // alumno de abajo del dedo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function alternarPausa() {
    const ahoraMs = Date.now();
    setCronometro((actual) => (actual.arranqueMs === null ? reanudar(actual, ahoraMs) : pausar(actual, ahoraMs)));
    setFrenado(false);
    setAhora(ahoraMs);
  }

  function reiniciar() {
    const ahoraMs = Date.now();
    setCronometro(reanudar(CRONOMETRO_INICIAL, ahoraMs));
    setFrenado(false);
    setAhora(ahoraMs);
  }

  function frenar() {
    const ahoraMs = Date.now();
    setCronometro((actual) => pausar(actual, ahoraMs));
    setFrenado(true);
    setAhora(ahoraMs);
  }

  function cargarYCerrar() {
    onCargar(aCargar);
    onCerrar();
  }

  const numero = formatearReloj(restante ?? transcurrido);
  const progreso = objetivoSegundos === null || objetivoSegundos === 0 ? 0 : transcurrido / objetivoSegundos;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATION.overlay }}
      // Tocar afuera cierra sólo cuando no hay nada que perder: recién abierto,
      // o con la cuenta terminada y el tiempo ya cargado. Con el reloj corriendo
      // —o pausado a la mitad— un dedo mal apoyado tiraría la serie a la basura,
      // así que ahí se cierra a propósito: con la X, con Escape o cargando.
      onClick={() => {
        if (terminado || transcurrido === 0) onCerrar();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-night/90 p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`Cronómetro · ${titulo}`}
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
        transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className={`relative flex w-full max-w-sm flex-col items-center gap-5 rounded-lg bg-surface p-6 ${
          terminado ? "ring-2 ring-emerald-500" : ""
        }`}
      >
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar cronómetro"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-surface-high text-muted transition-colors hover:text-blue-light"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="max-w-[80%] text-center text-xs font-bold uppercase tracking-wide text-muted">{titulo}</p>

        <div className="relative flex h-[140px] w-[140px] items-center justify-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle
              cx="60"
              cy="60"
              r={RADIO}
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              className="text-surface-high"
            />
            {objetivoSegundos !== null && (
              <circle
                cx="60"
                cy="60"
                r={RADIO}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={PERIMETRO}
                // El anillo se vacía a medida que corre el tiempo. Terminado
                // vuelve a estar entero, en verde: ahí ya no mide nada, marca
                // que la serie se completó.
                strokeDashoffset={terminado ? 0 : PERIMETRO * Math.min(1, progreso)}
                className={terminado ? "text-emerald-500" : "text-blue-light"}
              />
            )}
          </svg>
          {/* role="timer" con aria-live off: leer cada segundo en voz alta sería
              insoportable. El final sí se anuncia, en el párrafo de abajo. */}
          <span
            role="timer"
            aria-live="off"
            className={`font-display text-4xl leading-none tracking-tight tabular-nums ${
              terminado ? "text-emerald-500" : "text-ink"
            }`}
          >
            {numero}
          </span>
        </div>

        <p aria-live="polite" className="min-h-[2.5rem] text-center text-sm text-body">
          {terminado ? (
            <span className="flex items-center justify-center gap-1.5 font-bold text-emerald-500">
              <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} />
              ¡Listo! Cargamos {formatearReloj(aCargar)} en la serie.
            </span>
          ) : frenado ? (
            <>Hiciste {formatearReloj(transcurrido)}.</>
          ) : objetivoSegundos === null ? (
            <>Contando para arriba: frená cuando no des más.</>
          ) : (
            <>Objetivo: {formatearReloj(objetivoSegundos)}</>
          )}
        </p>

        {terminado ? (
          <div className="flex w-full gap-3">
            <button
              type="button"
              onClick={reiniciar}
              className="flex flex-1 items-center justify-center gap-2 rounded-full border border-surface-high bg-transparent py-3 font-bold text-body transition-colors hover:border-blue-light hover:text-ink"
            >
              <RotateCcw className="h-4 w-4" />
              De nuevo
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={onCerrar}
              className="glow-emerald flex-1 rounded-full bg-emerald-600 py-3 font-bold text-ink transition-transform hover:-translate-y-0.5"
            >
              Listo
            </button>
          </div>
        ) : frenado ? (
          <div className="flex w-full gap-3">
            <button
              type="button"
              onClick={alternarPausa}
              className="flex flex-1 items-center justify-center gap-2 rounded-full border border-surface-high bg-transparent py-3 font-bold text-body transition-colors hover:border-blue-light hover:text-ink"
            >
              <Play className="h-4 w-4" />
              Seguir
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={cargarYCerrar}
              className="glow-emerald flex-1 rounded-full bg-emerald-600 py-3 font-bold text-ink transition-transform hover:-translate-y-0.5"
            >
              Cargar {formatearReloj(aCargar)}
            </button>
          </div>
        ) : (
          <div className="flex w-full items-center gap-3">
            <button
              type="button"
              onClick={reiniciar}
              aria-label="Reiniciar cronómetro"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-surface-high text-body transition-colors hover:border-blue-light hover:text-ink"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={alternarPausa}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-surface-high py-3 font-bold text-ink transition-colors hover:text-blue-light"
            >
              {corriendo ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {corriendo ? "Pausar" : "Seguir"}
            </button>
            <button
              type="button"
              onClick={frenar}
              aria-label="Terminar antes"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-surface-high text-danger transition-colors hover:border-danger"
            >
              <Square className="h-4 w-4" fill="currentColor" />
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
