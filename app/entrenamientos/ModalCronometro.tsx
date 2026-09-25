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
import { sonarAlarma } from "@/lib/sonido";
import { useWakeLock } from "@/hooks/useWakeLock";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { AnilloProgreso } from "@/components/reloj/AnilloProgreso";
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-night/85 p-4 backdrop-blur-md"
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
        className={`relative flex w-full max-w-sm flex-col items-center gap-5 overflow-hidden rounded-[2rem] border bg-gradient-to-b from-surface to-night px-6 pb-6 pt-7 shadow-[0_30px_80px_-30px_rgb(0_0_0_/_0.9)] transition-colors duration-500 ${
          terminado ? "border-emerald-500/40" : "border-white/[0.08]"
        }`}
      >
        {/* Luz de fondo, del color del momento. */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full blur-3xl transition-colors duration-500 ${
            terminado ? "bg-emerald-500/25" : pausado ? "bg-transparent" : "bg-blue/30"
          }`}
        />

        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar cronómetro"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-muted transition-colors hover:text-blue-light"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="relative max-w-[80%] text-center text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">{titulo}</p>

        <AnilloProgreso progreso={progreso} tono={tono} grosor={10} className="h-56 w-56">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.22em] text-muted">
            {terminado ? "Completado" : objetivoSegundos === null ? "Transcurrido" : "Restante"}
          </span>
          {/* role="timer" con aria-live off: leer cada segundo en voz alta sería
              insoportable. El final sí se anuncia, en el párrafo de abajo. */}
          <span role="timer" aria-live="off" aria-label={numero} className="my-0.5">
            <DigitosReloj
              texto={numero}
              className={`text-[4.5rem] transition-colors duration-300 ${
                terminado ? "text-emerald-400" : pausado ? "text-muted" : tono === "urgente" ? "text-[#ffb4a8]" : "text-ink"
              }`}
            />
          </span>
          {objetivoSegundos !== null && !terminado && (
            <span className="text-xs font-semibold text-muted">de {formatearReloj(objetivoSegundos)}</span>
          )}
        </AnilloProgreso>

        <p aria-live="polite" className="relative min-h-[2.5rem] text-center text-sm text-body">
          {terminado ? (
            <span className="flex items-center justify-center gap-1.5 font-bold text-emerald-400">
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
          <div className="relative flex w-full gap-3">
            <button
              type="button"
              onClick={reiniciar}
              className="flex flex-1 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 py-3.5 font-bold text-body transition-colors hover:border-white/20 hover:text-ink"
            >
              <RotateCcw className="h-4 w-4" />
              De nuevo
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={onCerrar}
              className="glow-emerald flex-1 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 py-3.5 font-bold text-ink shadow-[inset_0_1px_0_rgb(255_255_255_/_25%)] transition-transform hover:-translate-y-0.5"
            >
              Listo
            </button>
          </div>
        ) : frenado ? (
          <div className="relative flex w-full gap-3">
            <button
              type="button"
              onClick={alternarPausa}
              className="flex flex-1 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/5 py-3.5 font-bold text-body transition-colors hover:border-white/20 hover:text-ink"
            >
              <Play className="h-4 w-4" fill="currentColor" />
              Seguir
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={cargarYCerrar}
              className="glow-emerald flex-1 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 py-3.5 font-bold text-ink shadow-[inset_0_1px_0_rgb(255_255_255_/_25%)] transition-transform hover:-translate-y-0.5"
            >
              Cargar {formatearReloj(aCargar)}
            </button>
          </div>
        ) : (
          <div className="relative flex w-full items-center justify-center gap-5">
            <button
              type="button"
              onClick={reiniciar}
              aria-label="Reiniciar cronómetro"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-body transition-colors hover:border-white/20 hover:text-ink"
            >
              <RotateCcw className="h-5 w-5" />
            </button>
            <button
              ref={botonPrincipalRef}
              type="button"
              onClick={alternarPausa}
              aria-label={corriendo ? "Pausar" : "Seguir"}
              className="boton-rojo flex h-[4.75rem] w-[4.75rem] items-center justify-center rounded-full outline-none transition-transform focus-visible:ring-2 focus-visible:ring-blue-light focus-visible:ring-offset-4 focus-visible:ring-offset-surface active:scale-95"
            >
              {corriendo ? <Pause className="h-7 w-7" fill="currentColor" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
            </button>
            <button
              type="button"
              onClick={frenar}
              aria-label="Terminar antes"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-danger transition-colors hover:border-danger/60"
            >
              <Square className="h-4 w-4" fill="currentColor" />
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
    </PortalCuerpo>
  );
}
