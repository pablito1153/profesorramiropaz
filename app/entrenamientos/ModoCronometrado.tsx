"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, Flag, Minus, Pause, Play, Plus, RotateCcw, Timer, X } from "lucide-react";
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
import { AnilloProgreso } from "@/components/reloj/AnilloProgreso";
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

  const titulo = `${esAmrap ? "AMRAP" : "EMOM"} · ${totalMinutos} min`;

  // Cómo se pinta el reloj ahora (ver lib/reloj-visual.ts).
  const tono = mostrarResultado ? "base" : tonoDelReloj({ fase: estado.fase, pausado, segundosRestantes: segundosTramo });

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
      <div className="flex flex-1 flex-col items-center justify-center gap-8 px-5 pb-10 text-center">
        <ZonaReloj tono="base">
          <AnilloProgreso
            progreso={fraccionRestante(-transcurrido, CUENTA_REGRESIVA_MS)}
            tema="ambar"
            tono="base"
            className={TAMANO_ANILLO}
          >
            <span className="text-[0.6875rem] font-bold uppercase tracking-[0.24em] text-yellow-300">Preparate</span>
            <motion.span
              key={estado.cuentaRegresiva}
              initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, scale: 1.6, filter: "blur(6px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ duration: 0.35, ease: EASE_OUT }}
              className="font-display text-[min(34vw,19vh,9.5rem)] leading-[0.9] text-ink"
            >
              {estado.cuentaRegresiva}
            </motion.span>
          </AnilloProgreso>
        </ZonaReloj>
        <div className="tarjeta-vidrio flex w-full max-w-sm flex-col gap-1 rounded-2xl px-4 py-3">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">
            {esAmrap ? "Arrancás con" : "Minuto 1"}
          </span>
          <span className="text-base font-bold text-ink">{esAmrap ? primeraLinea(bloque.ejercicios) : primeraLinea(minutos[0] ?? [])}</span>
        </div>
      </div>
    );
  } else if (amrap && ejecucion) {
    contenido = (
      <>
        <div className="flex flex-1 flex-col items-center gap-6 overflow-y-auto px-5 pb-6 pt-1 text-center">
          <ZonaReloj tono={tono}>
            <AnilloProgreso
              progreso={fraccionRestante(amrap.restanteTotalMs, totalSegundos * 1000)}
              tema="ambar"
              tono={tono}
              className={TAMANO_ANILLO}
            >
              <span className="text-[0.6875rem] font-bold uppercase tracking-[0.24em] text-muted">Restante</span>
              <NumeroReloj ms={amrap.restanteTotalMs} tono={tono} />
              <span className="mt-1 text-xs font-semibold text-muted">de {totalMinutos} min</span>
            </AnilloProgreso>
          </ZonaReloj>

          <div className="tarjeta-vidrio flex w-full max-w-sm items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
            <div className="flex flex-col items-start">
              <span className="text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">Vas por la ronda</span>
              <span className="relative">
                <motion.span
                  key={ejecucion.rondas}
                  initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.3, ease: EASE_OUT }}
                  className="block bg-gradient-to-b from-yellow-200 to-orange-400 bg-clip-text font-display text-6xl leading-[0.9] text-transparent"
                >
                  {ejecucion.rondas + 1}
                </motion.span>
              </span>
            </div>
            <span className="text-right text-sm text-body">
              <span className="block font-display text-3xl leading-none tabular-nums text-ink">{ejecucion.rondas}</span>
              {ejecucion.rondas === 1 ? "ronda completa" : "rondas completas"}
            </span>
          </div>

          <div className="flex w-full max-w-sm flex-col gap-2">
            <span className="px-1 text-left text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">En cada ronda</span>
            <ListaEjercicios ejercicios={bloque.ejercicios} />
          </div>
        </div>

        <div className="panel-vidrio relative flex flex-col [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-md gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <div className="flex items-stretch gap-3">
            <button
              type="button"
              onClick={() => sumarRonda(-1)}
              disabled={ejecucion.rondas === 0}
              aria-label="Restar una ronda"
              className="tarjeta-vidrio flex w-[4.5rem] shrink-0 items-center justify-center rounded-full text-ink transition-transform active:scale-95 disabled:opacity-35"
            >
              <Minus className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => sumarRonda(1)}
              className={`boton-ambar relative flex min-h-[4.75rem] flex-1 items-center justify-center gap-2 overflow-hidden rounded-full font-display text-3xl uppercase tracking-tight transition-[transform,opacity] active:scale-[0.97] ${pausado ? "opacity-45" : ""}`}
            >
              {/* Onda de confirmación en cada ronda sumada. */}
              {!reducirMovimiento && ejecucion.rondas > 0 && (
                <motion.span
                  key={`onda-${ejecucion.rondas}`}
                  aria-hidden="true"
                  initial={{ opacity: 0.55, scale: 0.2 }}
                  animate={{ opacity: 0, scale: 2.4 }}
                  transition={{ duration: 0.6, ease: EASE_OUT }}
                  className="pointer-events-none absolute h-24 w-24 rounded-full bg-white"
                />
              )}
              <Plus className="relative h-7 w-7" strokeWidth={3} />
              <span className="relative">Ronda completa</span>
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
        <div className="relative flex flex-1 flex-col items-center gap-5 overflow-y-auto px-5 pb-6 pt-1 text-center">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-yellow-300">
              Minuto <span className="tabular-nums">{emom.intervalo + 1}</span> / {emom.totalIntervalos}
            </span>
            {(bloque.vueltas ?? 1) > 1 && (
              <span className="tarjeta-vidrio rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-body">
                Vuelta {emom.vuelta} / {bloque.vueltas}
              </span>
            )}
          </div>

          <ZonaReloj tono={tono}>
            {/* Onda al cambiar de minuto, además del pitido y la vibración. */}
            {!reducirMovimiento && emom.intervalo > 0 && tono !== "pausa" && (
              <motion.span
                key={`onda-${emom.intervalo}`}
                aria-hidden="true"
                initial={{ opacity: 0.7, scale: 0.92 }}
                animate={{ opacity: 0, scale: 1.3 }}
                transition={{ duration: 1.1, ease: EASE_OUT }}
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-yellow-300"
              />
            )}
            <AnilloProgreso
              progreso={fraccionRestante(emom.restanteIntervaloMs, SEGUNDOS_POR_INTERVALO_EMOM * 1000)}
              tema="ambar"
              tono={tono}
              marcas={{ total: emom.totalIntervalos, hechas: emom.intervalo }}
              className={TAMANO_ANILLO}
            >
              <span className="text-[0.6875rem] font-bold uppercase tracking-[0.24em] text-muted">Este minuto</span>
              <NumeroReloj ms={emom.restanteIntervaloMs} tono={tono} />
              <span className="mt-1 text-xs font-semibold text-muted">
                Total <span className="tabular-nums text-body">{formatearReloj(emom.restanteTotalMs)}</span>
              </span>
            </AnilloProgreso>
          </ZonaReloj>

          <motion.div
            key={emom.intervalo}
            initial={reducirMovimiento ? { opacity: 0 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="flex w-full max-w-sm flex-col gap-2"
          >
            <span className="px-1 text-left text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-yellow-300">Ahora</span>
            <ListaEjercicios ejercicios={actuales} destacada />
          </motion.div>

          <div className="tarjeta-vidrio flex w-full max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-left">
            <span className="text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">{siguientes ? "Próximo" : "Último minuto"}</span>
            {siguientes && <span className="min-w-0 flex-1 truncate text-sm font-bold text-body">{primeraLinea(siguientes)}</span>}
          </div>
        </div>

        <div className="panel-vidrio relative flex flex-col [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-md gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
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
      {/* Fondo: una luz ámbar que baja desde arriba y el punteado de la app. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_55%_at_50%_0%,rgb(250_204_21_/_9%),transparent_70%),radial-gradient(rgb(242_245_251_/_5%)_1px,transparent_1.2px)] bg-[length:100%_100%,22px_22px]"
      />

      <header className="relative flex items-center justify-between gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCerrar}
          aria-label={ejecucion && !mostrarResultado ? "Minimizar (el reloj sigue)" : "Cerrar"}
          className="tarjeta-vidrio flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:text-yellow-300"
        >
          {ejecucion && !mostrarResultado ? <ChevronDown className="h-5 w-5" /> : <X className="h-5 w-5" />}
        </button>
        <div className="flex min-w-0 flex-col items-center gap-1 text-center">
          <span className="flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-3 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.16em] text-yellow-300">
            <Timer className="h-3.5 w-3.5" />
            {titulo}
          </span>
          <span className="max-w-[60vw] truncate text-xs font-semibold text-muted">{bloque.nombre}</span>
        </div>
        <span className="h-11 w-11" aria-hidden="true" />
      </header>

      {pausado && !mostrarResultado && estado.fase !== "terminado" && (
        <div className="relative mb-1 flex justify-center">
          <span className="tarjeta-vidrio flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-body">
            <span className="h-2 w-2 animate-pulse rounded-full bg-yellow-300 motion-reduce:animate-none" />
            Pausado
          </span>
        </div>
      )}

      {contenido}
    </motion.div>,
    document.body,
  );
}

/** El anillo grande: entra en el ancho de un teléfono y deja lugar abajo en pantallas bajas. */
const TAMANO_ANILLO = "h-[min(74vw,42vh,20rem)] w-[min(74vw,42vh,20rem)]";

const COLOR_NUMERO = {
  base: "text-ink",
  urgente: "text-[#ff8a80]",
  pausa: "text-muted",
  listo: "text-emerald-400",
} as const;

const COLOR_HALO = {
  base: "bg-yellow-400/25",
  urgente: "bg-red-500/30",
  pausa: "bg-transparent",
  listo: "bg-emerald-500/25",
} as const;

/** El anillo con su resplandor detrás, que respira mientras el reloj corre. */
function ZonaReloj({ tono, children }: { tono: TonoReloj; children: React.ReactNode }) {
  return (
    <div className="relative flex items-center justify-center">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-[12%] rounded-full blur-3xl transition-colors duration-500 ${COLOR_HALO[tono]} ${
          tono === "base" || tono === "urgente" ? "reloj-halo" : ""
        }`}
      />
      {children}
    </div>
  );
}

/** El número del reloj: dígitos que ruedan, con el texto real para lectores de pantalla. */
function NumeroReloj({ ms, tono }: { ms: number; tono: TonoReloj }) {
  const texto = formatearReloj(ms);
  return (
    <span role="timer" aria-live="off" aria-label={texto} className="my-1">
      <DigitosReloj
        texto={texto}
        className={`text-[min(22vw,12.5vh,5.75rem)] transition-colors duration-300 ${COLOR_NUMERO[tono]} ${
          tono === "urgente" ? "animate-pulse motion-reduce:animate-none" : ""
        }`}
      />
    </span>
  );
}

/** "10 Burpees" (o "10 Burpees + 5 Dominadas" si comparten minuto). */
function primeraLinea(ejercicios: EjercicioPlanificado[]): string {
  return ejercicios.map((e) => `${prescripcion(e)} ${e.nombre}`).join(" + ");
}

/**
 * Los ejercicios como filas de vidrio: la prescripción en una ficha ámbar y el
 * nombre al lado. `destacada` es el minuto actual de un EMOM: más grande y con
 * un borde de luz.
 */
function ListaEjercicios({ ejercicios, destacada = false }: { ejercicios: EjercicioPlanificado[]; destacada?: boolean }) {
  return (
    <ul className="flex w-full flex-col gap-2">
      {ejercicios.map((e) => (
        <li
          key={e.id}
          className={`tarjeta-vidrio flex items-center gap-3 rounded-2xl text-left ${
            destacada ? "border-yellow-400/35 px-4 py-4 shadow-[0_0_32px_-12px_rgb(250_204_21_/_45%)]" : "px-3.5 py-3"
          }`}
        >
          <span
            className={`shrink-0 rounded-xl bg-gradient-to-b from-yellow-300/20 to-orange-500/10 text-center font-display leading-none text-yellow-300 ring-1 ring-inset ring-yellow-400/25 ${
              destacada ? "min-w-[4.25rem] px-2 py-2 text-4xl" : "min-w-14 px-2 py-1.5 text-2xl"
            }`}
          >
            {prescripcion(e)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className={`font-extrabold leading-tight text-ink ${destacada ? "text-xl" : "text-base"}`}>{e.nombre}</span>
            {e.observaciones && <span className="text-xs italic text-emerald-400">{e.observaciones}</span>}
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
  return (
    <div className="flex items-stretch gap-3">
      <button
        type="button"
        onClick={onPausa}
        className={`flex flex-[1.4] items-center justify-center gap-2 rounded-full font-bold transition-transform active:scale-[0.97] ${
          grande ? "min-h-16 text-lg" : "min-h-12"
        } ${pausado ? "boton-ambar" : "tarjeta-vidrio text-ink"}`}
      >
        {pausado ? <Play className="h-5 w-5" fill="currentColor" /> : <Pause className="h-5 w-5" fill="currentColor" />}
        {pausado ? "Seguir" : "Pausar"}
      </button>
      <button
        type="button"
        onClick={onTerminar}
        className={`flex flex-1 items-center justify-center gap-2 rounded-full border border-white/10 font-bold text-muted transition-colors hover:border-white/20 hover:text-ink ${
          grande ? "min-h-16 text-lg" : "min-h-12"
        }`}
      >
        <Flag className="h-4 w-4" />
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
      <div className="flex flex-1 flex-col items-center gap-7 overflow-y-auto px-5 pb-6 pt-2">
        <div className="flex flex-col items-center text-center">
          <p className="flex items-baseline gap-2">
            <span className="bg-gradient-to-b from-yellow-200 via-yellow-400 to-orange-500 bg-clip-text font-display text-[8.5rem] leading-[0.85] text-transparent drop-shadow-[0_8px_30px_rgb(250_204_21_/_25%)]">
              {totalMinutos}
            </span>
            <span className="font-display text-4xl leading-none text-ink">min</span>
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-body">
            {esAmrap
              ? "Hacé todas las rondas que puedas. Marcá cada ronda completa a medida que la terminás."
              : "Al empezar cada minuto hacé lo que toca y descansá lo que sobre."}
          </p>
          {!esAmrap && (
            <div className="mt-4 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]">
              <span className="tarjeta-vidrio rounded-full px-3 py-1 text-body">Ciclo de {minutosCiclo} min</span>
              <span className="text-muted">×</span>
              <span className="tarjeta-vidrio rounded-full px-3 py-1 text-body">{bloque.vueltas} vueltas</span>
            </div>
          )}
        </div>

        {esAmrap ? (
          <div className="flex w-full max-w-sm flex-col gap-2">
            <span className="px-1 text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">En cada ronda</span>
            <ListaEjercicios ejercicios={bloque.ejercicios} />
          </div>
        ) : (
          // Los minutos del ciclo como una línea de tiempo.
          <ol className="flex w-full max-w-sm flex-col">
            {minutos.map((corrida, i) => (
              <li key={corrida[0].id} className="relative flex gap-3 pb-4 last:pb-0">
                {i < minutos.length - 1 && (
                  <span aria-hidden="true" className="absolute bottom-0 left-[1.0625rem] top-10 w-px bg-gradient-to-b from-yellow-400/40 to-yellow-400/5" />
                )}
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-yellow-400/40 bg-night font-display text-xl leading-none text-yellow-300 shadow-[0_0_18px_-6px_rgb(250_204_21_/_60%)]">
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="pt-2 text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">Minuto {i + 1}</span>
                  <ListaEjercicios ejercicios={corrida} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="panel-vidrio relative flex flex-col [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-md gap-2 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <button
          type="button"
          onClick={onEmpezar}
          className="boton-ambar flex min-h-[4.75rem] items-center justify-center gap-2.5 rounded-full font-display text-3xl uppercase tracking-tight transition-transform active:scale-[0.97]"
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
      <div className="flex flex-1 flex-col items-center gap-6 overflow-y-auto px-5 pb-6 pt-2">
        <div className="flex flex-col items-center gap-3 text-center">
          {tiempoCumplido && (
            <ZonaReloj tono="listo">
              <AnilloProgreso progreso={1} tema="ambar" tono="listo" grosor={14} className="h-28 w-28">
                <Check className="h-10 w-10 text-emerald-400" strokeWidth={3} />
              </AnilloProgreso>
            </ZonaReloj>
          )}
          <p className="font-display text-6xl leading-none text-ink">{tiempoCumplido ? "¡Tiempo!" : "Tu resultado"}</p>
          <p className="max-w-xs text-sm leading-relaxed text-body">
            {esAmrap
              ? "¿Cuántas rondas completas hiciste y cuántas repeticiones de la que quedó a medias?"
              : "¿En cuántos minutos llegaste a hacer todo lo que tocaba?"}
          </p>
        </div>

        <div className="flex w-full max-w-sm flex-col gap-3">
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

        {error && <p className="text-center text-sm font-bold text-danger">{error}</p>}
      </div>

      <div className="panel-vidrio relative flex flex-col [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-md gap-2 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <button
          type="button"
          onClick={guardar}
          className="glow-emerald flex min-h-16 items-center justify-center rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 font-display text-2xl uppercase tracking-tight text-ink shadow-[inset_0_1px_0_rgb(255_255_255_/_25%)] transition-transform active:scale-[0.97]"
        >
          Guardar resultado
        </button>
        {onVolverAlReloj ? (
          <button type="button" onClick={onVolverAlReloj} className="min-h-12 rounded-full text-sm font-bold text-muted hover:text-ink">
            Volver al reloj
          </button>
        ) : (
          <button
            type="button"
            onClick={onRepetir}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-full text-sm font-bold text-muted hover:text-ink"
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
    <div className="tarjeta-vidrio flex flex-col items-center gap-2 rounded-2xl px-4 pb-4 pt-3">
      <p className="text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-muted">{etiqueta}</p>
      <div className="flex w-full items-center gap-3">
        <button
          type="button"
          onClick={() => onCambiar((actual) => acotar(actual - 1))}
          disabled={valor <= 0}
          aria-label={`Restar uno a ${etiqueta}`}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-ink transition-transform active:scale-95 disabled:opacity-35"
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
          className="h-16 min-w-0 flex-1 rounded-xl bg-transparent text-center font-display text-6xl text-ink outline-none [appearance:textfield] focus:ring-2 focus:ring-yellow-400/70 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          onClick={() => onCambiar((actual) => acotar(actual + 1))}
          disabled={valor >= maximo}
          aria-label={`Sumar uno a ${etiqueta}`}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-ink transition-transform active:scale-95 disabled:opacity-35"
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}
