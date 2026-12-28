"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Flag, Minus, Pause, Play, Plus, RotateCcw, X } from "lucide-react";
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
  SEGUNDOS_POR_INTERVALO_EMOM,
  transcurridoMs,
  validarResultado,
  type EjecucionEnCurso,
  type ResultadoBloque,
} from "@/lib/bloques-cronometrados";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { fraccionRestante, tonoDelReloj, type TonoReloj } from "@/lib/reloj-visual";
import { NivelReloj } from "./NivelReloj";
import { DigitosReloj } from "@/components/reloj/DigitosReloj";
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

  const titulo = `${esAmrap ? "AMRAP" : "EMOM"} de ${totalMinutos} min`;

  // Cómo se pinta el reloj ahora (ver lib/reloj-visual.ts).
  const tono = mostrarResultado ? (terminado ? "listo" : "pausa") : tonoDelReloj({ fase: estado.fase, pausado, segundosRestantes: segundosTramo });

  let contenido: React.ReactNode;
  /** Cuánto color queda en el fondo: 1 lleno, 0 vacío. */
  let nivel = 1;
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
    nivel = fraccionRestante(-transcurrido, CUENTA_REGRESIVA_MS);
    contenido = (
      <div className="relative flex flex-1 flex-col items-center justify-center px-5 pb-16 text-center">
        <p className="font-display text-4xl text-white">Preparate</p>
        <motion.span
          key={estado.cuentaRegresiva}
          initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, scale: 1.35 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25, ease: EASE_OUT }}
          className="font-display text-[min(70vw,42vh,20rem)] leading-none text-white"
        >
          {estado.cuentaRegresiva}
        </motion.span>
        <p className="max-w-sm text-xl font-bold leading-snug text-white">
          Arrancás con {esAmrap ? primeraLinea(bloque.ejercicios.slice(0, 1)) : primeraLinea(minutos[0] ?? [])}
        </p>
      </div>
    );
  } else if (amrap && ejecucion) {
    nivel = fraccionRestante(amrap.restanteTotalMs, totalSegundos * 1000);
    contenido = (
      <>
        <div className="relative flex flex-1 flex-col items-center gap-6 overflow-y-auto px-5 pb-12 text-center">
          <div className="flex flex-col items-center">
            <NumeroReloj ms={amrap.restanteTotalMs} tono={tono} />
            <p className="text-lg font-bold text-white">
              Vas por la ronda{" "}
              <motion.span
                key={ejecucion.rondas}
                initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
                className="inline-block font-display text-4xl leading-none"
              >
                {ejecucion.rondas + 1}
              </motion.span>
            </p>
          </div>
          <ListaEjercicios ejercicios={bloque.ejercicios} />
        </div>

        <div className="pie-reloj flex flex-col gap-3">
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => sumarRonda(-1)}
              disabled={ejecucion.rondas === 0}
              aria-label="Restar una ronda"
              className="flex w-18 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-transform active:scale-95 disabled:opacity-35"
            >
              <Minus className="h-6 w-6" strokeWidth={3} />
            </button>
            <button
              type="button"
              onClick={() => sumarRonda(1)}
              className={`fondo-hecho flex min-h-19 flex-1 items-center justify-center gap-2 rounded-full font-display text-3xl transition-[transform,opacity] active:scale-[0.97] ${pausado ? "opacity-45" : ""}`}
            >
              <Plus className="h-7 w-7" strokeWidth={3.5} />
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
    nivel = fraccionRestante(emom.restanteIntervaloMs, SEGUNDOS_POR_INTERVALO_EMOM * 1000);
    contenido = (
      <>
        <div className="relative flex flex-1 flex-col items-center gap-5 overflow-y-auto px-5 pb-12 text-center">
          {/* Un tramo por minuto, como la cabecera del entrenamiento. */}
          <div aria-hidden="true" className="flex w-full max-w-lg gap-[3px]">
            {Array.from({ length: emom.totalIntervalos }, (_, i) => (
              <span key={i} className={`h-1.5 min-w-0 flex-1 ${i <= emom.intervalo ? "bg-white" : "bg-white/25"}`} />
            ))}
          </div>
          <div className="flex flex-col items-center">
            <p className="font-display text-2xl text-white">
              Minuto {emom.intervalo + 1} de {emom.totalIntervalos}
            </p>
            <NumeroReloj ms={emom.restanteIntervaloMs} tono={tono} />
            <p className="text-lg font-medium tabular-nums text-white">Quedan {formatearReloj(emom.restanteTotalMs)} en total</p>
          </div>

          <motion.div
            key={emom.intervalo}
            initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="flex w-full flex-col items-center"
          >
            <ListaEjercicios ejercicios={actuales} destacada />
          </motion.div>

          <p className="max-w-lg text-lg font-medium leading-snug text-white">
            {siguientes ? <>Después: {primeraLinea(siguientes)}</> : "Es el último minuto"}
          </p>
        </div>

        <div className="pie-reloj">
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
      className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-surface"
    >
      <NivelReloj progreso={nivel} tono={tono} />

      <header className="relative flex items-center gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCerrar}
          aria-label={ejecucion && !mostrarResultado ? "Minimizar (el reloj sigue)" : "Cerrar"}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-night/35 text-white transition-transform active:scale-95"
        >
          {ejecucion && !mostrarResultado ? <ChevronDown className="h-6 w-6" /> : <X className="h-6 w-6" />}
        </button>
        <div className="flex min-w-0 flex-1 flex-col text-white">
          <span className="font-display text-2xl leading-tight">{titulo}</span>
          <span className="truncate text-sm font-medium">{bloque.nombre}</span>
        </div>
        {pausado && !mostrarResultado && estado.fase !== "terminado" && (
          <span className="rounded-full bg-white px-4 py-1.5 font-bold text-night">En pausa</span>
        )}
      </header>

      {contenido}
    </motion.div>,
    document.body,
  );
}

/** El número del reloj: dígitos que ruedan, con el texto real para lectores de pantalla. */
function NumeroReloj({ ms, tono }: { ms: number; tono: TonoReloj }) {
  const texto = formatearReloj(ms);
  return (
    <span role="timer" aria-live="off" aria-label={texto}>
      <DigitosReloj
        texto={texto}
        className={`text-[min(38vw,25vh,14rem)] transition-colors duration-300 ${tono === "urgente" ? "text-yellow-300" : "text-white"}`}
      />
    </span>
  );
}

/** "10 Burpees" (o "10 Burpees + 5 Dominadas" si comparten minuto). */
function primeraLinea(ejercicios: EjercicioPlanificado[]): string {
  return ejercicios.map((e) => `${prescripcion(e)} ${e.nombre}`).join(" + ");
}

/** Los ejercicios en renglones, sin cajas: cuánto y qué. `destacada` es el minuto actual de un EMOM. */
function ListaEjercicios({ ejercicios, destacada = false }: { ejercicios: EjercicioPlanificado[]; destacada?: boolean }) {
  return (
    <ul className="flex w-full max-w-lg flex-col divide-y divide-white/25 border-y border-white/25 text-white">
      {ejercicios.map((e) => (
        <li key={e.id} className={`flex items-center gap-4 text-left ${destacada ? "py-4" : "py-2.5"}`}>
          <span className={`shrink-0 text-right font-display leading-none ${destacada ? "min-w-20 text-6xl" : "min-w-14 text-4xl"}`}>
            {prescripcion(e)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className={`font-bold leading-tight ${destacada ? "text-2xl" : "text-lg"}`}>{e.nombre}</span>
            {e.observaciones && <span className="text-[0.9375rem] leading-snug">{e.observaciones}</span>}
          </span>
        </li>
      ))}
    </ul>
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
  const alto = grande ? "min-h-19 text-2xl" : "min-h-14 text-lg";
  return (
    <div className="flex items-stretch gap-2">
      <button
        type="button"
        onClick={onPausa}
        className={`flex flex-[1.4] items-center justify-center gap-2 rounded-full font-bold transition-[transform,background-color] active:scale-[0.97] ${alto} ${
          pausado ? "bg-white text-night" : "bg-surface-high text-ink"
        }`}
      >
        {pausado ? <Play className="h-6 w-6" fill="currentColor" /> : <Pause className="h-6 w-6" fill="currentColor" />}
        {pausado ? "Seguir" : "Pausar"}
      </button>
      <button
        type="button"
        onClick={onTerminar}
        className={`flex flex-1 items-center justify-center gap-2 rounded-full font-bold text-body transition-[transform,color] hover:text-ink active:scale-[0.97] ${alto}`}
      >
        <Flag className="h-5 w-5" />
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
      <div className="relative flex flex-1 flex-col items-center gap-6 overflow-y-auto px-5 pb-12 pt-2 text-center text-white">
        <p className="flex items-baseline gap-2 font-display">
          <span className="text-[min(48vw,30vh,14rem)] leading-[0.85]">{totalMinutos}</span>
          <span className="text-4xl">min</span>
        </p>
        <p className="max-w-sm text-lg font-medium leading-snug">
          {esAmrap
            ? "Hacé todas las rondas que puedas. Marcá cada ronda completa a medida que la terminás."
            : `Al empezar cada minuto hacé lo que toca y descansá lo que sobre. Son ${bloque.vueltas} vueltas de ${minutosCiclo} min.`}
        </p>
        {esAmrap ? (
          <ListaEjercicios ejercicios={bloque.ejercicios} />
        ) : (
          <ol className="flex w-full max-w-lg flex-col gap-4 text-left">
            {minutos.map((corrida, i) => (
              <li key={corrida[0].id} className="flex flex-col gap-1.5">
                <span className="font-display text-xl">Minuto {i + 1}</span>
                <ListaEjercicios ejercicios={corrida} />
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="pie-reloj flex flex-col gap-2">
        <button
          type="button"
          onClick={onEmpezar}
          className="flex min-h-19 items-center justify-center gap-2.5 rounded-full bg-white font-display text-3xl text-[#a50d20] transition-transform active:scale-[0.97]"
        >
          <Play className="h-7 w-7" fill="currentColor" />
          Empezar
        </button>
        <p className="text-center text-[0.9375rem] text-body">Arranca con una cuenta regresiva de 3 segundos.</p>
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
      <div className="relative flex flex-1 flex-col items-center gap-6 overflow-y-auto px-5 pb-12 pt-4 text-center text-white">
        <div className="flex flex-col items-center gap-2">
          <p className="font-display text-6xl leading-none">{tiempoCumplido ? "¡Tiempo!" : "Tu resultado"}</p>
          <p className="max-w-sm text-lg font-medium leading-snug">
            {esAmrap
              ? "¿Cuántas rondas completas hiciste y cuántas repeticiones de la que quedó a medias?"
              : "¿En cuántos minutos llegaste a hacer todo lo que tocaba?"}
          </p>
        </div>

        <div className="flex w-full max-w-lg flex-col gap-6">
          {esAmrap ? (
            <>
              <Contador etiqueta="Rondas completas" valor={rondas} maximo={RONDAS_MAX} onCambiar={setRondas} />
              <Contador etiqueta="Repeticiones extra" valor={reps} maximo={REPS_EXTRA_MAX} onCambiar={setReps} />
            </>
          ) : (
            <Contador
              etiqueta={`Minutos completados (de ${totalMinutos})`}
              valor={minutos}
              maximo={totalMinutos}
              onCambiar={setMinutos}
            />
          )}
        </div>

        {error && <p className="rounded-full bg-night px-4 py-2 font-bold text-danger">{error}</p>}
      </div>

      <div className="pie-reloj flex flex-col gap-1">
        <button
          type="button"
          onClick={guardar}
          className="fondo-hecho flex min-h-19 items-center justify-center rounded-full font-display text-3xl transition-transform active:scale-[0.97]"
        >
          Guardar resultado
        </button>
        {onVolverAlReloj ? (
          <button type="button" onClick={onVolverAlReloj} className="min-h-12 rounded-full font-bold text-body hover:text-ink">
            Volver al reloj
          </button>
        ) : (
          <button
            type="button"
            onClick={onRepetir}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-full font-bold text-body hover:text-ink"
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
    <div className="flex flex-col items-center">
      <p className="font-display text-2xl">{etiqueta}</p>
      <div className="flex w-full items-center gap-3">
        <button
          type="button"
          onClick={() => onCambiar((actual) => acotar(actual - 1))}
          disabled={valor <= 0}
          aria-label={`Restar uno a ${etiqueta}`}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-night/35 text-white transition-transform active:scale-95 disabled:opacity-35"
        >
          <Minus className="h-7 w-7" strokeWidth={3} />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={maximo}
          value={valor}
          onChange={(e) => onCambiar(acotar(Number(e.target.value) || 0))}
          aria-label={etiqueta}
          className="tablero-numero h-24 flex-1 font-display text-8xl"
        />
        <button
          type="button"
          onClick={() => onCambiar((actual) => acotar(actual + 1))}
          disabled={valor >= maximo}
          aria-label={`Sumar uno a ${etiqueta}`}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-night/35 text-white transition-transform active:scale-95 disabled:opacity-35"
        >
          <Plus className="h-7 w-7" strokeWidth={3} />
        </button>
      </div>
    </div>
  );
}
