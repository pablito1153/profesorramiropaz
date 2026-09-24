"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Minus, Pause, Play, Plus, RotateCcw, Timer, X } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado } from "@/lib/rutinas";
import { agruparEnCorridas } from "@/lib/agrupamiento";
import { vibrar } from "@/lib/haptics";
import { pitido, prepararSonido } from "@/lib/sonido";
import {
  CUENTA_REGRESIVA_MS,
  duracionTotalSegundos,
  estadoAmrap,
  estadoEmom,
  formatearReloj,
  iniciarReloj,
  minutosDelCiclo,
  pausarReloj,
  prescripcion,
  reanudarReloj,
  REPS_EXTRA_MAX,
  RONDAS_MAX,
  transcurridoMs,
  validarResultado,
  type EjecucionEnCurso,
  type ResultadoBloque,
} from "@/lib/bloques-cronometrados";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { useAhora } from "@/hooks/useAhora";
import { useWakeLock } from "@/hooks/useWakeLock";

/** Lo que el alumno confirma al terminar (el esfuerzo y el comentario se cargan después, en la tarjeta). */
export type ValoresResultado = Pick<ResultadoBloque, "rondas" | "repsExtra" | "minutosCompletados">;

/**
 * Pantalla de ejecución de un AMRAP/EMOM, a pantalla completa y pensada para
 * usar el teléfono mientras se entrena: el reloj primero, después el ejercicio
 * y las repeticiones, la ronda o el minuto, y una sola acción grande.
 *
 * El reloj NO vive acá: es `ejecucion.reloj` (timestamps), que guarda el padre
 * en el borrador de la sesión. Cerrar esta pantalla con el reloj corriendo no
 * lo frena — es "minimizar" —, y volver a abrirla lo muestra donde va. Tampoco
 * se atrasa si el teléfono se bloquea o se cambia de pestaña: el tiempo se
 * recalcula a partir del inicio cada vez que se repinta.
 *
 * Va por portal a `document.body`: la tarjeta del bloque vive adentro de
 * contenedores animados con `transform`, que atraparían a un `position: fixed`.
 */
export function ModoCronometrado({
  bloque,
  ejecucion,
  resultado,
  onCambiarEjecucion,
  onGuardarResultado,
  onCerrar,
}: {
  bloque: BloquePlanificado;
  ejecucion: EjecucionEnCurso | null;
  /** El resultado ya cargado, si lo hay: abre directo en "editar resultado". */
  resultado: ResultadoBloque | null;
  onCambiarEjecucion: (ejecucion: EjecucionEnCurso | null) => void;
  onGuardarResultado: (valores: ValoresResultado) => void;
  onCerrar: () => void;
}) {
  const esAmrap = bloque.modalidad === "amrap";
  const config = { modalidad: bloque.modalidad, duracionSegundos: bloque.duracionSegundos, vueltas: bloque.vueltas };
  const totalSegundos = duracionTotalSegundos(config, bloque.ejercicios) ?? 0;
  const totalMinutos = Math.round(totalSegundos / 60);
  const minutosCiclo = minutosDelCiclo(bloque.ejercicios);
  const minutos = agruparEnCorridas(bloque.ejercicios);

  const pausado = ejecucion?.reloj.pausadoDesde != null;
  const [ahora, refrescar] = useAhora(ejecucion !== null && !pausado);
  useWakeLock(ejecucion !== null && !pausado);
  const reducirMovimiento = useReducedMotion();

  const [pidioTerminar, setPidioTerminar] = useState(false);
  const [editando, setEditando] = useState(ejecucion === null && resultado !== null);

  const transcurrido = ejecucion ? transcurridoMs(ejecucion.reloj, ahora) : -CUENTA_REGRESIVA_MS;
  const amrap = esAmrap ? estadoAmrap(transcurrido, totalSegundos) : null;
  const emom = esAmrap ? null : estadoEmom(transcurrido, minutosCiclo, bloque.vueltas ?? 0);
  const estado = amrap ?? emom!;
  const terminado = ejecucion !== null && estado.fase === "terminado";
  const mostrarResultado = editando || pidioTerminar || terminado;

  // Segundos que quedan del tramo que importa: del minuto en EMOM, del total en AMRAP.
  const segundosTramo = Math.ceil((emom ? emom.restanteIntervaloMs : estado.restanteTotalMs) / 1000);

  // Feedback sonoro y táctil. Se dispara al CAMBIAR algo calculado (fase,
  // cuenta regresiva, minuto, últimos segundos) respecto de lo que se vio
  // antes: al volver de segundo plano varios minutos después suena una sola
  // vez, no una ráfaga, y pausado no suena nada.
  const previo = useRef<{ fase: string; cuenta: number; intervalo: number; segundos: number } | null>(null);
  const intervalo = emom?.intervalo ?? 0;
  useEffect(() => {
    if (ejecucion === null || pausado) {
      previo.current = null;
      return;
    }
    const actual = { fase: estado.fase, cuenta: estado.cuentaRegresiva, intervalo, segundos: segundosTramo };
    const antes = previo.current;
    previo.current = actual;
    if (!antes) return;

    if (actual.fase === "cuenta" && actual.cuenta !== antes.cuenta) {
      pitido(660, 90);
    } else if (antes.fase === "cuenta" && actual.fase === "corriendo") {
      pitido(988, 260);
      vibrar(80);
    } else if (actual.fase === "terminado" && antes.fase !== "terminado") {
      pitido(988, 450);
      vibrar([120, 60, 120, 60, 220]);
    } else if (!esAmrap && actual.fase === "corriendo" && actual.intervalo !== antes.intervalo) {
      pitido(988, 220);
      vibrar([70, 40, 70]);
    } else if (actual.fase === "corriendo" && actual.segundos !== antes.segundos && actual.segundos >= 1 && actual.segundos <= 3) {
      pitido(660, 70, 0.18);
    }
  }, [ejecucion, pausado, estado.fase, estado.cuentaRegresiva, intervalo, segundosTramo, esAmrap]);

  // Sin scroll de la página de atrás mientras la pantalla está abierta.
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // En la vista previa del profe esta pantalla vive adentro de otro modal: que no se cierren los dos.
      e.stopPropagation();
      onCerrar();
    }
    window.addEventListener("keydown", alTeclear, true);
    return () => window.removeEventListener("keydown", alTeclear, true);
  }, [onCerrar]);

  function empezar() {
    // El toque de "Empezar" es lo que habilita el audio en Safari.
    prepararSonido();
    pitido(660, 90);
    refrescar();
    setPidioTerminar(false);
    setEditando(false);
    onCambiarEjecucion({ reloj: iniciarReloj(Date.now()), rondas: 0 });
  }

  function alternarPausa() {
    if (!ejecucion) return;
    const momento = Date.now();
    refrescar();
    onCambiarEjecucion({
      ...ejecucion,
      reloj: pausado ? reanudarReloj(ejecucion.reloj, momento) : pausarReloj(ejecucion.reloj, momento),
    });
  }

  function sumarRonda(delta: number) {
    if (!ejecucion) return;
    vibrar(25);
    onCambiarEjecucion({ ...ejecucion, rondas: Math.min(RONDAS_MAX, Math.max(0, ejecucion.rondas + delta)) });
  }

  /** "Terminar" antes de tiempo: se congela el reloj y se pasa a cargar el resultado (se puede volver). */
  function terminarAntes() {
    if (ejecucion && !pausado) onCambiarEjecucion({ ...ejecucion, reloj: pausarReloj(ejecucion.reloj, Date.now()) });
    setPidioTerminar(true);
  }

  function volverAlReloj() {
    if (ejecucion && pausado) {
      refrescar();
      onCambiarEjecucion({ ...ejecucion, reloj: reanudarReloj(ejecucion.reloj, Date.now()) });
    }
    setPidioTerminar(false);
  }

  function guardar(valores: ValoresResultado) {
    onGuardarResultado(valores);
    onCambiarEjecucion(null);
    onCerrar();
  }

  const titulo = `${esAmrap ? "AMRAP" : "EMOM"} · ${totalMinutos} min`;

  let contenido: React.ReactNode;
  if (mostrarResultado) {
    contenido = (
      <PantallaResultado
        esAmrap={esAmrap}
        totalMinutos={totalMinutos}
        tiempoCumplido={terminado}
        rondasIniciales={resultado?.rondas ?? ejecucion?.rondas ?? 0}
        repsIniciales={resultado?.repsExtra ?? 0}
        minutosIniciales={
          resultado?.minutosCompletados ?? (terminado ? totalMinutos : Math.min(totalMinutos, emom?.intervalo ?? 0))
        }
        onGuardar={guardar}
        onVolverAlReloj={ejecucion && !terminado ? volverAlReloj : null}
        onRepetir={empezar}
      />
    );
  } else if (!ejecucion) {
    contenido = <PantallaInicio bloque={bloque} esAmrap={esAmrap} totalMinutos={totalMinutos} minutosCiclo={minutosCiclo} onEmpezar={empezar} />;
  } else if (estado.fase === "cuenta") {
    contenido = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <p className="text-sm font-bold uppercase tracking-[0.12em] text-yellow-400">Preparate</p>
        <motion.p
          key={estado.cuentaRegresiva}
          initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, scale: 1.4 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
          className="font-display text-[11rem] leading-none text-ink"
        >
          {estado.cuentaRegresiva}
        </motion.p>
        <p className="text-sm text-muted">{esAmrap ? primeraLinea(bloque.ejercicios) : `Minuto 1: ${primeraLinea(minutos[0] ?? [])}`}</p>
      </div>
    );
  } else if (amrap && ejecucion) {
    contenido = (
      <>
        <div className="flex flex-1 flex-col items-center gap-5 overflow-y-auto px-5 pb-4 pt-2 text-center">
          <div className="flex flex-col items-center">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Tiempo restante</p>
            <p className="font-display text-[7.5rem] leading-[0.9] tabular-nums text-ink sm:text-[9rem]">
              {formatearReloj(amrap.restanteTotalMs)}
            </p>
            <BarraProgreso progreso={amrap.progreso} />
          </div>

          <div className="flex flex-col items-center gap-0.5">
            <p className="font-display text-5xl leading-none text-yellow-400">Ronda {ejecucion.rondas + 1}</p>
            <p className="text-sm text-muted">
              {ejecucion.rondas} {ejecucion.rondas === 1 ? "ronda completa" : "rondas completas"}
            </p>
          </div>

          <ListaEjercicios ejercicios={bloque.ejercicios} grande />
        </div>

        <div className="flex flex-col gap-3 border-t border-surface-high bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <div className="flex items-stretch gap-3">
            <button
              type="button"
              onClick={() => sumarRonda(-1)}
              disabled={ejecucion.rondas === 0}
              aria-label="Restar una ronda"
              className="flex w-20 shrink-0 items-center justify-center rounded-lg bg-surface-high text-ink transition-transform active:scale-95 disabled:opacity-40"
            >
              <Minus className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => sumarRonda(1)}
              className="glow-blue flex min-h-20 flex-1 items-center justify-center gap-2 rounded-lg bg-blue font-display text-3xl uppercase tracking-tight text-ink transition-transform active:scale-[0.97]"
            >
              <Plus className="h-7 w-7" strokeWidth={3} />
              Ronda completa
            </button>
          </div>
          <ControlesReloj pausado={pausado} onPausa={alternarPausa} onTerminar={terminarAntes} />
        </div>
      </>
    );
  } else if (emom) {
    const actuales = minutos[emom.indiceEnCiclo] ?? [];
    const siguientes = emom.indiceSiguiente === null ? null : (minutos[emom.indiceSiguiente] ?? []);
    contenido = (
      <>
        {/* Destello al cambiar de minuto, además del pitido y la vibración. */}
        {!reducirMovimiento && (
          <motion.span
            key={`destello-${emom.intervalo}`}
            aria-hidden="true"
            initial={{ opacity: emom.intervalo === 0 ? 0 : 0.35 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-0 bg-yellow-400"
          />
        )}
        <div className="relative flex flex-1 flex-col items-center gap-5 overflow-y-auto px-5 pb-4 pt-2 text-center">
          <div className="flex flex-col items-center gap-1">
            <p className="font-display text-4xl leading-none text-yellow-400">
              Minuto {emom.intervalo + 1} / {emom.totalIntervalos}
            </p>
            {(bloque.vueltas ?? 1) > 1 && (
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                Vuelta {emom.vuelta} de {bloque.vueltas}
              </p>
            )}
          </div>

          <div className="flex flex-col items-center">
            <p className="font-display text-[7.5rem] leading-[0.9] tabular-nums text-ink sm:text-[9rem]">
              {formatearReloj(emom.restanteIntervaloMs)}
            </p>
            <SegmentosMinutos total={emom.totalIntervalos} actual={emom.intervalo} />
          </div>

          <motion.div
            key={emom.intervalo}
            initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            className="w-full"
          >
            <ListaEjercicios ejercicios={actuales} grande />
          </motion.div>

          <div className="flex w-full flex-col gap-1 rounded-lg bg-surface px-4 py-3 text-left">
            <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-muted">
              {siguientes ? "Próximo" : "Último minuto"}
            </p>
            {siguientes && <p className="text-sm font-bold text-body">{primeraLinea(siguientes)}</p>}
          </div>

          <p className="text-sm text-muted">
            Quedan <span className="font-bold tabular-nums text-body">{formatearReloj(emom.restanteTotalMs)}</span> en total
          </p>
        </div>

        <div className="relative flex flex-col gap-3 border-t border-surface-high bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <ControlesReloj pausado={pausado} onPausa={alternarPausa} onTerminar={terminarAntes} grande />
        </div>
      </>
    );
  }

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: MOTION_DURATION.overlay }}
      role="dialog"
      aria-modal="true"
      aria-label={`${titulo} · ${bloque.nombre}`}
      className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-night"
    >
      <header className="relative flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCerrar}
          aria-label={ejecucion && !mostrarResultado ? "Minimizar (el reloj sigue)" : "Cerrar"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
        >
          {ejecucion && !mostrarResultado ? <ChevronDown className="h-5 w-5" /> : <X className="h-5 w-5" />}
        </button>
        <div className="flex min-w-0 flex-col items-center text-center">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-yellow-400">
            <Timer className="h-3.5 w-3.5" />
            {titulo}
          </span>
          <span className="truncate text-xs text-muted">{bloque.nombre}</span>
        </div>
        <span className="h-11 w-11" aria-hidden="true" />
      </header>

      {pausado && !mostrarResultado && estado.fase !== "terminado" && (
        <div className="relative mx-5 rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-3 py-2 text-center text-sm font-bold text-yellow-400">
          Pausado
        </div>
      )}

      {contenido}
    </motion.div>,
    document.body,
  );
}

/** "10 Burpees" (o "10 Burpees + 5 Dominadas" si comparten minuto). */
function primeraLinea(ejercicios: EjercicioPlanificado[]): string {
  return ejercicios.map((e) => `${prescripcion(e)} ${e.nombre}`).join(" + ");
}

function ListaEjercicios({ ejercicios, grande = false }: { ejercicios: EjercicioPlanificado[]; grande?: boolean }) {
  return (
    <ul className="flex w-full flex-col gap-2">
      {ejercicios.map((e) => (
        <li
          key={e.id}
          className={`flex items-center gap-3 rounded-lg bg-surface text-left ${grande ? "px-4 py-3.5" : "px-3 py-2.5"}`}
        >
          <span
            className={`shrink-0 rounded-md bg-yellow-400/15 text-center font-display leading-none text-yellow-400 ${
              grande ? "min-w-16 px-2 py-1.5 text-3xl" : "min-w-12 px-1.5 py-1 text-xl"
            }`}
          >
            {prescripcion(e)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className={`font-extrabold leading-tight text-ink ${grande ? "text-lg" : "text-sm"}`}>{e.nombre}</span>
            {e.observaciones && <span className="text-xs italic text-emerald-500">{e.observaciones}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function BarraProgreso({ progreso }: { progreso: number }) {
  return (
    <div className="mt-3 h-2 w-full max-w-xs overflow-hidden rounded-full bg-surface-high">
      <div className="h-full rounded-full bg-yellow-400 transition-[width] duration-300" style={{ width: `${progreso * 100}%` }} />
    </div>
  );
}

/** Una rayita por minuto: los pasados llenos, el actual resaltado. */
function SegmentosMinutos({ total, actual }: { total: number; actual: number }) {
  return (
    <div className="mt-3 flex w-full max-w-xs gap-1" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 rounded-full ${i < actual ? "bg-yellow-400/60" : i === actual ? "bg-yellow-400" : "bg-surface-high"}`}
        />
      ))}
    </div>
  );
}

function ControlesReloj({
  pausado,
  onPausa,
  onTerminar,
  grande = false,
}: {
  pausado: boolean;
  onPausa: () => void;
  onTerminar: () => void;
  grande?: boolean;
}) {
  return (
    <div className="flex items-stretch gap-3">
      <button
        type="button"
        onClick={onPausa}
        className={`flex flex-1 items-center justify-center gap-2 rounded-lg font-bold transition-transform active:scale-[0.97] ${
          grande ? "min-h-16 text-lg" : "min-h-12"
        } ${pausado ? "glow-blue bg-blue text-ink" : "bg-surface-high text-ink"}`}
      >
        {pausado ? <Play className="h-5 w-5" fill="currentColor" /> : <Pause className="h-5 w-5" fill="currentColor" />}
        {pausado ? "Seguir" : "Pausar"}
      </button>
      <button
        type="button"
        onClick={onTerminar}
        className={`flex flex-1 items-center justify-center rounded-lg border border-surface-high font-bold text-muted transition-colors hover:text-ink ${
          grande ? "min-h-16 text-lg" : "min-h-12"
        }`}
      >
        Terminar
      </button>
    </div>
  );
}

function PantallaInicio({
  bloque,
  esAmrap,
  totalMinutos,
  minutosCiclo,
  onEmpezar,
}: {
  bloque: BloquePlanificado;
  esAmrap: boolean;
  totalMinutos: number;
  minutosCiclo: number;
  onEmpezar: () => void;
}) {
  const minutos = agruparEnCorridas(bloque.ejercicios);
  return (
    <>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 pb-4 pt-2">
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="font-display text-7xl leading-none text-ink">{totalMinutos} min</p>
          <p className="text-sm text-body">
            {esAmrap
              ? "Hacé todas las rondas que puedas. Marcá cada ronda completa a medida que la terminás."
              : `Al empezar cada minuto hacé lo que toca y descansá lo que sobre. Ciclo de ${minutosCiclo} min × ${bloque.vueltas} vueltas.`}
          </p>
        </div>

        {esAmrap ? (
          <ListaEjercicios ejercicios={bloque.ejercicios} />
        ) : (
          <div className="flex flex-col gap-3">
            {minutos.map((corrida, i) => (
              <div key={corrida[0].id} className="flex flex-col gap-1.5">
                <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-yellow-400">Minuto {i + 1}</p>
                <ListaEjercicios ejercicios={corrida} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-surface-high bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <button
          type="button"
          onClick={onEmpezar}
          className="glow-blue flex min-h-20 items-center justify-center gap-2 rounded-lg bg-blue font-display text-3xl uppercase tracking-tight text-ink transition-transform active:scale-[0.97]"
        >
          <Play className="h-7 w-7" fill="currentColor" />
          Empezar
        </button>
        <p className="text-center text-xs text-muted">Arranca con una cuenta regresiva de 3 segundos.</p>
      </div>
    </>
  );
}

/** Carga del resultado al terminar (o al editar uno ya cargado). */
function PantallaResultado({
  esAmrap,
  totalMinutos,
  tiempoCumplido,
  rondasIniciales,
  repsIniciales,
  minutosIniciales,
  onGuardar,
  onVolverAlReloj,
  onRepetir,
}: {
  esAmrap: boolean;
  totalMinutos: number;
  tiempoCumplido: boolean;
  rondasIniciales: number;
  repsIniciales: number;
  minutosIniciales: number;
  onGuardar: (valores: ValoresResultado) => void;
  /** null si ya no se puede volver (el tiempo terminó o se está editando un resultado guardado). */
  onVolverAlReloj: (() => void) | null;
  onRepetir: () => void;
}) {
  const [rondas, setRondas] = useState(rondasIniciales);
  const [reps, setReps] = useState(repsIniciales);
  const [minutos, setMinutos] = useState(minutosIniciales);
  const [error, setError] = useState<string | null>(null);

  function guardar() {
    const valores: ValoresResultado = esAmrap
      ? { rondas, repsExtra: reps, minutosCompletados: null }
      : { rondas: null, repsExtra: null, minutosCompletados: minutos };
    const problema = validarResultado(esAmrap ? "amrap" : "emom", { ...valores, rpe: null, comentario: null }, totalMinutos);
    if (problema) {
      setError(problema);
      return;
    }
    vibrar(20);
    onGuardar(valores);
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 pb-4 pt-4">
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="font-display text-6xl leading-none text-ink">{tiempoCumplido ? "¡Tiempo!" : "Tu resultado"}</p>
          <p className="text-sm text-body">
            {esAmrap
              ? "¿Cuántas rondas completas hiciste y cuántas repeticiones de la que quedó a medias?"
              : "¿En cuántos minutos llegaste a hacer todo lo que tocaba?"}
          </p>
        </div>

        {esAmrap ? (
          <div className="flex flex-col gap-4">
            <Contador etiqueta="Rondas completas" valor={rondas} maximo={RONDAS_MAX} onCambiar={setRondas} />
            <Contador etiqueta="Repeticiones extra" valor={reps} maximo={REPS_EXTRA_MAX} onCambiar={setReps} />
          </div>
        ) : (
          <Contador
            etiqueta={`Minutos completados (de ${totalMinutos})`}
            valor={minutos}
            maximo={totalMinutos}
            onCambiar={setMinutos}
          />
        )}

        {error && <p className="text-center text-sm font-bold text-danger">{error}</p>}
      </div>

      <div className="flex flex-col gap-2 border-t border-surface-high bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <button
          type="button"
          onClick={guardar}
          className="flex min-h-16 items-center justify-center rounded-lg bg-emerald-600 font-display text-2xl uppercase tracking-tight text-ink transition-transform glow-emerald active:scale-[0.97]"
        >
          Guardar resultado
        </button>
        {onVolverAlReloj ? (
          <button type="button" onClick={onVolverAlReloj} className="min-h-12 rounded-lg text-sm font-bold text-muted hover:text-ink">
            Volver al reloj
          </button>
        ) : (
          <button
            type="button"
            onClick={onRepetir}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-lg text-sm font-bold text-muted hover:text-ink"
          >
            <RotateCcw className="h-4 w-4" />
            Hacerlo de nuevo
          </button>
        )}
      </div>
    </>
  );
}

/** Número grande con botones de − y + bien grandes para tocar con la mano cansada. */
function Contador({
  etiqueta,
  valor,
  maximo,
  onCambiar,
}: {
  etiqueta: string;
  valor: number;
  maximo: number;
  /** El setter de estado: los botones suman sobre el último valor, aunque se toquen muy rápido. */
  onCambiar: Dispatch<SetStateAction<number>>;
}) {
  const acotar = (n: number) => Math.min(maximo, Math.max(0, Math.round(n)));
  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</p>
      <div className="flex w-full items-center gap-3">
        <button
          type="button"
          onClick={() => onCambiar((actual) => acotar(actual - 1))}
          disabled={valor <= 0}
          aria-label={`Restar uno a ${etiqueta}`}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface-high text-ink transition-transform active:scale-95 disabled:opacity-40"
        >
          <Minus className="h-6 w-6" />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={maximo}
          value={valor}
          onChange={(e) => onCambiar(acotar(Number(e.target.value) || 0))}
          aria-label={etiqueta}
          className="h-16 min-w-0 flex-1 rounded-lg bg-surface text-center font-display text-5xl text-ink outline-none [appearance:textfield] focus:ring-2 focus:ring-yellow-400 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          onClick={() => onCambiar((actual) => acotar(actual + 1))}
          disabled={valor >= maximo}
          aria-label={`Sumar uno a ${etiqueta}`}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface-high text-ink transition-transform active:scale-95 disabled:opacity-40"
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
