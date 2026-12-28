"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, Square, X } from "lucide-react";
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
import { sonarAlarma } from "@/lib/sonido";
import { useWakeLock } from "@/hooks/useWakeLock";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { NivelReloj } from "./NivelReloj";
import { DigitosReloj } from "@/components/reloj/DigitosReloj";
import { PortalCuerpo } from "@/components/PortalCuerpo";

const MS_ENTRE_TICKS = 200;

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

  // Una plancha de dos minutos apaga la pantalla sola a la mitad y el aviso del final no llegaría.
  useWakeLock(corriendo);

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
  const pausado = cronometro.arranqueMs === null && !terminado;
  const tono = terminado ? "listo" : pausado ? "pausa" : restante !== null && restante >= 1 && restante <= 3 ? "urgente" : "base";
  // Con objetivo, el anillo se vacía con lo que falta. Sin objetivo (al fallo)
  // no hay nada que vaciar: la punta da una vuelta por minuto, como una aguja.
  const progreso = terminado
    ? 1
    : objetivoSegundos === null || objetivoSegundos === 0
      ? (transcurrido % 60) / 60
      : (restante ?? 0) / objetivoSegundos;

  // Por portal: la serie vive adentro del día, que se anima con `transform`, y
  // un ancestro con transform pasa a ser la referencia del `fixed` — el modal
  // quedaba centrado en ese contenedor (a veces fuera de la pantalla) en vez de
  // en la pantalla. Mismo motivo que TemporizadorDescanso y ModoCronometrado.
  return (
    <PortalCuerpo>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-night/85"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={`Cronómetro · ${titulo}`}
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
        transition={{ duration: MOTION_DURATION.panel, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full flex-col items-center overflow-hidden bg-surface text-white sm:h-auto sm:max-w-md sm:rounded-3xl"
      >
        <NivelReloj progreso={progreso} tono={tono} />

        <div className="relative flex w-full items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar cronómetro"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-night/35 transition-transform active:scale-95"
          >
            <X className="h-6 w-6" />
          </button>
          <p className="min-w-0 font-display text-2xl leading-tight">{titulo}</p>
        </div>

        <div className="relative flex w-full flex-1 flex-col items-center justify-center py-8">
          {/* role="timer" con aria-live off: leer cada segundo en voz alta sería
              insoportable. El final sí se anuncia, en el párrafo de abajo. */}
          <span role="timer" aria-live="off" aria-label={numero} className="my-0.5">
            <DigitosReloj
              texto={numero}
              className={`text-[min(38vw,28vh,11rem)] transition-colors duration-300 ${tono === "urgente" ? "text-yellow-300" : "text-white"}`}
            />
          </span>
          <p aria-live="polite" className="min-h-14 max-w-xs text-center text-xl font-medium leading-snug">
            {terminado ? (
              <>¡Listo! Cargamos {formatearReloj(aCargar)} en la serie.</>
            ) : frenado ? (
              <>Hiciste {formatearReloj(transcurrido)}.</>
            ) : objetivoSegundos === null ? (
              <>Contando para arriba: frená cuando no des más.</>
            ) : (
              <>Objetivo: {formatearReloj(objetivoSegundos)}</>
            )}
          </p>
        </div>

        <div className="pie-reloj">
        {terminado ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={reiniciar}
              className="flex min-h-19 flex-1 items-center justify-center gap-2 rounded-full bg-surface-high text-lg font-bold text-ink transition-transform active:scale-[0.97]"
            >
              <RotateCcw className="h-4 w-4" />
              De nuevo
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={onCerrar}
              className="fondo-hecho min-h-19 flex-[1.4] rounded-full font-display text-2xl outline-none transition-transform focus-visible:ring-3 focus-visible:ring-white active:scale-[0.97]"
            >
              Listo
            </button>
          </div>
        ) : frenado ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={alternarPausa}
              className="flex min-h-19 flex-1 items-center justify-center gap-2 rounded-full bg-surface-high text-lg font-bold text-ink transition-transform active:scale-[0.97]"
            >
              <Play className="h-4 w-4" fill="currentColor" />
              Seguir
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={cargarYCerrar}
              className="fondo-hecho min-h-19 flex-[1.4] rounded-full font-display text-2xl outline-none transition-transform focus-visible:ring-3 focus-visible:ring-white active:scale-[0.97]"
            >
              Cargar {formatearReloj(aCargar)}
            </button>
          </div>
        ) : (
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={reiniciar}
              aria-label="Reiniciar cronómetro"
              className="flex w-18 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-transform active:scale-95"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={alternarPausa}
              aria-label={corriendo ? "Pausar" : "Seguir"}
              className="flex min-h-19 flex-1 items-center justify-center gap-2 rounded-full bg-white font-display text-3xl text-night outline-none transition-transform focus-visible:ring-3 focus-visible:ring-blue-light active:scale-[0.97]"
            >
              {corriendo ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="h-7 w-7" fill="currentColor" />}
              {corriendo ? "Pausar" : "Seguir"}
            </button>
            <button
              type="button"
              onClick={frenar}
              aria-label="Terminar antes"
              className="flex w-18 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-transform active:scale-95"
            >
              <Square className="h-4 w-4" fill="currentColor" />
            </button>
          </div>
        )}
        </div>
      </motion.div>
    </motion.div>
    </PortalCuerpo>
  );
}
