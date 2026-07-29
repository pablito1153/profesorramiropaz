"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ChevronDown,
  Dumbbell,
  History,
  Loader2,
  MessageSquare,
  Play,
  X,
} from "lucide-react";
import type { BloquePlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import { formatearRepeticiones, repeticionesDeLaSerie } from "@/lib/repeticiones";
import { claseTamanioNombre } from "@/lib/texto";
import { CARA_RPE, DESCRIPCION_RPE } from "@/lib/rpe";
import { CaraRpe } from "@/components/CaraRpe";
import { IconoBloque } from "@/components/IconoBloque";
import { SliderEsfuerzo } from "@/components/SliderEsfuerzo";
import { SuccessToast } from "@/components/SuccessToast";
import { guardarSesionAction, type GuardarSesionState } from "./actions";

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function fechaCorta(fecha: string): string {
  return parsearFecha(fecha).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

export function RegistrarEntrenamiento({
  diaId,
  plan,
  ultimosRegistros,
}: {
  diaId: string;
  plan: BloquePlanificado[];
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
}) {
  const [state, action, pending] = useActionState<GuardarSesionState, FormData>(
    guardarSesionAction,
    undefined,
  );
  const [mediaAmpliada, setMediaAmpliada] = useState<{ media: MediaEjercicio; nombreEjercicio: string } | null>(
    null,
  );
  const focoPrevioRef = useRef<HTMLElement | null>(null);
  const cerrarModalRef = useRef<HTMLButtonElement>(null);
  const [comentariosAbiertos, setComentariosAbiertos] = useState<Set<string>>(() => new Set());
  const [mostrarToast, setMostrarToast] = useState(false);

  // Inputs controlados (no defaultValue/uncontrolled): React resetea los
  // <input> de un <form action={...}> a su defaultValue después de CADA
  // submit, incluso si el server action devuelve un error. Como ahora
  // "terminar entrenamiento" exige que todo esté cargado, un intento
  // fallido con inputs sin controlar le borraba al alumno todo lo que ya
  // había tipeado. Con estado propio, el valor sobrevive al re-render que
  // dispara el error.
  const [valores, setValores] = useState<Record<string, { peso: string; repeticiones: string }>>(() => {
    const iniciales: Record<string, { peso: string; repeticiones: string }> = {};
    for (const bloque of plan) {
      for (const ej of bloque.ejercicios) {
        for (let numeroSerie = 1; numeroSerie <= ej.series; numeroSerie++) {
          iniciales[`${ej.id}-${numeroSerie}`] = {
            peso: "",
            repeticiones: String(repeticionesDeLaSerie(ej.repeticiones, numeroSerie)),
          };
        }
      }
    }
    return iniciales;
  });

  const [detalleEjercicio, setDetalleEjercicio] = useState<Record<string, { rpe: number; comentario: string }>>(
    () => {
      const iniciales: Record<string, { rpe: number; comentario: string }> = {};
      for (const bloque of plan) {
        for (const ej of bloque.ejercicios) {
          iniciales[ej.id] = { rpe: 5, comentario: "" };
        }
      }
      return iniciales;
    },
  );

  const [comentarioSesion, setComentarioSesion] = useState("");

  function actualizarValor(clave: string, campo: "peso" | "repeticiones", valor: string) {
    setValores((prev) => ({
      ...prev,
      [clave]: { ...prev[clave], [campo]: valor },
    }));
  }

  function actualizarDetalle(ejercicioId: string, campo: "rpe" | "comentario", valor: number | string) {
    setDetalleEjercicio((prev) => ({
      ...prev,
      [ejercicioId]: { ...prev[ejercicioId], [campo]: valor },
    }));
  }

  function toggleComentario(ejercicioId: string) {
    setComentariosAbiertos((prev) => {
      const next = new Set(prev);
      if (next.has(ejercicioId)) next.delete(ejercicioId);
      else next.add(ejercicioId);
      return next;
    });
  }

  // El toast se dispara ajustando estado durante el render al detectar que
  // `state` cambió (patrón recomendado por React para esto, ver "Adjusting
  // some state when a prop changes"), no en un efecto: evita el set-state-
  // en-efecto que dispararía un render en cascada solo para reflejar algo
  // que ya sabemos durante el render mismo. La vibración sí va en un
  // efecto aparte porque es una llamada a una API externa, no estado.
  const [ultimoStateVisto, setUltimoStateVisto] = useState(state);
  if (state !== ultimoStateVisto) {
    setUltimoStateVisto(state);
    if (state?.ok === true) setMostrarToast(true);
  }

  useEffect(() => {
    if (state?.ok === true) vibrar(15);
  }, [state]);

  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!mediaAmpliada) return;
    // Mueve el foco al modal al abrir y lo devuelve a la miniatura que lo
    // disparó al cerrar (Escape, click afuera, o navegar a otro ejercicio):
    // sin esto, un usuario de teclado/lector de pantalla pierde el lugar.
    cerrarModalRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMediaAmpliada(null);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      focoPrevioRef.current?.focus();
    };
  }, [mediaAmpliada]);

  return (
    <>
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="diaId" value={diaId} />

      {plan
        .filter((bloque) => bloque.ejercicios.length > 0)
        .map((bloque) => (
          <details key={bloque.id} name="bloques-dia" className="group rounded-lg bg-surface p-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-1 py-1">
              <span className="flex items-center gap-2">
                <IconoBloque nombre={bloque.nombre} className="h-8 w-8 shrink-0 text-blue-light group-open:hidden" />
                <h3 className="text-xs font-bold uppercase tracking-wide text-body">{bloque.nombre}</h3>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>

            <div className="flex flex-col gap-3 pt-3">
              {bloque.ejercicios.map((ej) => {
                const ultimoRegistro = ultimosRegistros[ej.ejercicioId];
                const detalle = detalleEjercicio[ej.id] ?? { rpe: 5, comentario: "" };

                return (
                  <fieldset key={ej.id} className="flex flex-col gap-3 rounded-md bg-surface-high p-4">
                    <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
                    <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
                    <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
                    <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />

                    {/* 1. Nombre + observaciones del profesor. Div normal, no <legend>: un
                        <legend> se posiciona por fuera del flujo normal del fieldset (se
                        "monta" sobre su borde), así que ignora el fondo redondeado y el
                        texto que envuelve a dos líneas termina mitad adentro/mitad afuera
                        de bg-surface-high. Un <legend> chico y oculto alcanza para la
                        accesibilidad del fieldset (nombre del grupo). */}
                    <legend className="sr-only">{ej.nombre}</legend>
                    <div className="flex items-start justify-between gap-2 px-1 font-bold text-ink">
                      <span className="flex min-w-0 items-center gap-2">
                        <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
                        <span className={claseTamanioNombre(ej.nombre)}>{ej.nombre}</span>
                      </span>
                      {ej.observaciones && (
                        <span className="max-w-[65%] text-right text-xs font-normal italic text-emerald-500">
                          {ej.observaciones}
                        </span>
                      )}
                    </div>

                    {/* 2. Vista previa del video/foto de demostración */}
                    {ej.media.length > 0 && (
                      <div className="scroll-blue flex snap-x gap-2 overflow-x-auto px-1">
                        {ej.media.map((m) => (
                          <button
                            type="button"
                            key={m.id}
                            onClick={(e) => {
                              focoPrevioRef.current = e.currentTarget;
                              setMediaAmpliada({ media: m, nombreEjercicio: ej.nombre });
                            }}
                            aria-label={`Ver ${ej.nombre} a pantalla completa`}
                            className="hover-media relative aspect-video w-full shrink-0 snap-center overflow-hidden rounded-md bg-surface"
                          >
                            {m.tipo === "imagen" ? (
                              <Image
                                src={m.url}
                                alt={ej.nombre}
                                fill
                                sizes="(min-width: 640px) 480px, 100vw"
                                className="object-cover"
                              />
                            ) : (
                              <>
                                <Image
                                  src={`https://img.youtube.com/vi/${m.url}/hqdefault.jpg`}
                                  alt={ej.nombre}
                                  fill
                                  sizes="(min-width: 640px) 480px, 100vw"
                                  className="object-cover"
                                />
                                <span className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-night/70 text-ink">
                                  <Play className="h-4 w-4" fill="currentColor" />
                                </span>
                              </>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 3. Series: tabla con serie, repeticiones, kg de la última vez (referencia) y kg de hoy (editable) */}
                    <div className="flex flex-col gap-2">
                      <span className="flex items-center gap-1.5 px-1 text-xs font-normal uppercase tracking-wide text-muted">
                        <span className="text-yellow-400">
                          Objetivo:{" "}
                          {formatearRepeticiones(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                          })}
                        </span>
                        {ultimoRegistro && (
                          <>
                            <span className="text-surface-high">·</span>
                            <History className="h-3 w-3 text-blue-light" />
                            Última vez: {fechaCorta(ultimoRegistro.fecha)}
                          </>
                        )}
                      </span>
                      <div className="grid grid-cols-[0.6fr_0.8fr_1fr_1fr] items-center gap-x-2 gap-y-2 rounded-md bg-surface p-3">
                        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                          Serie
                        </span>
                        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                          {ej.tipoMedida === "tiempo" ? "Seg" : "Reps"}
                        </span>
                        <span
                          className={`text-center text-[0.65rem] font-bold uppercase tracking-wide ${ej.sinPeso ? "text-muted/50" : "text-muted"}`}
                        >
                          Últ. vez
                        </span>
                        <span
                          className={`text-center text-[0.65rem] font-bold uppercase tracking-wide ${ej.sinPeso ? "text-muted/50" : "text-blue-light"}`}
                        >
                          Hoy
                        </span>

                        {Array.from({ length: ej.series }, (_, idx) => {
                          const numeroSerie = idx + 1;
                          const clave = `${ej.id}-${numeroSerie}`;
                          const valor = valores[clave] ?? { peso: "", repeticiones: "" };
                          const pesoAnterior = ultimoRegistro?.series.find((s) => s.numeroSerie === numeroSerie)?.peso;

                          return (
                            <div key={numeroSerie} className="contents">
                              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-md bg-blue text-sm font-bold text-ink">
                                {numeroSerie}
                              </span>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                name={`reps-${ej.id}-${numeroSerie}`}
                                value={valor.repeticiones}
                                onChange={(e) => actualizarValor(clave, "repeticiones", e.target.value)}
                                aria-label={`${ej.tipoMedida === "tiempo" ? "Segundos" : "Repeticiones"}, serie ${numeroSerie} de ${ej.nombre}`}
                                className="hover-field w-full rounded-md bg-surface-high px-2 py-1.5 text-center text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                              />
                              <span className="w-full rounded-md bg-transparent px-2 py-1.5 text-center text-sm italic text-muted">
                                {ej.sinPeso ? "—" : pesoAnterior !== undefined ? pesoAnterior : "—"}
                              </span>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.5"
                                min="0"
                                name={`peso-${ej.id}-${numeroSerie}`}
                                value={valor.peso}
                                onChange={(e) => actualizarValor(clave, "peso", e.target.value)}
                                disabled={ej.sinPeso}
                                placeholder={ej.sinPeso ? "—" : "kg"}
                                aria-label={`Kilos, serie ${numeroSerie} de ${ej.nombre}`}
                                className={`hover-field w-full rounded-md px-2 py-1.5 text-center text-sm outline-none transition-shadow focus:ring-2 focus:ring-blue-light ${
                                  ej.sinPeso
                                    ? "cursor-not-allowed border border-surface-high bg-surface text-muted opacity-50"
                                    : "border border-blue-light/50 bg-surface-high text-ink"
                                }`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 4. RPE */}
                    <div className="flex flex-col gap-3 px-1">
                      <label
                        htmlFor={`rpe-${ej.id}`}
                        className="text-center text-xs font-bold uppercase tracking-wide text-muted"
                      >
                        Esfuerzo percibido
                      </label>
                      <input type="hidden" name={`rpe-${ej.id}`} value={detalle.rpe} />
                      <SliderEsfuerzo
                        id={`rpe-${ej.id}`}
                        valor={detalle.rpe}
                        onChange={(valor) => actualizarDetalle(ej.id, "rpe", valor)}
                      />
                      <div className="grid grid-cols-3 items-center">
                        <span className="text-2xl font-extrabold" style={{ color: CARA_RPE[detalle.rpe].color }}>
                          {detalle.rpe}
                        </span>
                        <span className="text-center text-sm text-muted">{DESCRIPCION_RPE[detalle.rpe]}</span>
                        <CaraRpe valor={detalle.rpe} className="h-9 w-9 shrink-0 justify-self-end" />
                      </div>
                    </div>

                    {/* 5. Comentarios del alumno para este ejercicio */}
                    <div className="flex flex-col gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => toggleComentario(ej.id)}
                        className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:text-ink"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        {comentariosAbiertos.has(ej.id)
                          ? "Ocultar comentario"
                          : detalle.comentario
                            ? "Editar comentario"
                            : "Dejar comentario"}
                      </button>
                      {/* Se mantiene montado (solo oculto) aunque esté colapsado: así el
                          valor viaja igual en el FormData y no se pierde un comentario
                          cargado antes solo por haber cerrado el acordeón. */}
                      <textarea
                        name={`comentario-${ej.id}`}
                        value={detalle.comentario}
                        onChange={(e) => actualizarDetalle(ej.id, "comentario", e.target.value)}
                        placeholder="¿Te costó particularmente? ¿Algún dolor o incomodidad?"
                        rows={2}
                        hidden={!comentariosAbiertos.has(ej.id)}
                        className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                      />
                    </div>
                  </fieldset>
                );
              })}
            </div>
          </details>
        ))}

      <div className="flex flex-col gap-2 rounded-lg border border-surface-high bg-transparent p-4">
        <label htmlFor="comentarioSesion" className="text-xs font-bold uppercase tracking-wide text-muted">
          ¿Cómo te sentiste hoy?
        </label>
        <textarea
          id="comentarioSesion"
          name="comentarioSesion"
          value={comentarioSesion}
          onChange={(e) => setComentarioSesion(e.target.value)}
          placeholder="Contale al profe si tuviste algún dolor, malestar o algo para destacar del entrenamiento de hoy."
          rows={3}
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
        />
      </div>

      {state?.ok === false && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-emerald-600 py-3 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-emerald enabled:hover:-translate-y-0.5"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dumbbell className="h-4 w-4" />}
        Terminar entrenamiento
      </button>
    </form>

    <AnimatePresence>
      {mostrarToast && (
        <SuccessToast
          titulo="¡Entrenamiento terminado!"
          descripcion="Sumaste un entrenamiento más a tu racha."
          onClose={() => setMostrarToast(false)}
        />
      )}
    </AnimatePresence>

    <AnimatePresence>
      {mediaAmpliada && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          role="dialog"
          aria-modal="true"
          onClick={() => setMediaAmpliada(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-night/90 p-4"
        >
          <button
            ref={cerrarModalRef}
            type="button"
            onClick={() => setMediaAmpliada(null)}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
          >
            <X className="h-5 w-5" />
          </button>
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-full max-w-full"
          >
            {mediaAmpliada.media.tipo === "imagen" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mediaAmpliada.media.url}
                alt={mediaAmpliada.nombreEjercicio}
                className="max-h-[85vh] max-w-full rounded-md object-contain"
              />
            ) : (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${mediaAmpliada.media.url}?autoplay=1&rel=0`}
                title={`Video de ejemplo: ${mediaAmpliada.nombreEjercicio}`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="aspect-video max-h-[85vh] w-[90vw] rounded-md"
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
