"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Dumbbell, HelpCircle, Loader2, Play, PlayCircle, X } from "lucide-react";
import type { BloquePlanificado, MediaEjercicio, SesionRegistrada } from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import { claseTamanioNombre } from "@/lib/texto";
import { SuccessToast } from "@/components/SuccessToast";
import { guardarSesionAction, type GuardarSesionState } from "./actions";

export function RegistrarEntrenamiento({
  fecha,
  plan,
  sesion,
}: {
  fecha: string;
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
}) {
  const [state, action, pending] = useActionState<GuardarSesionState, FormData>(
    guardarSesionAction,
    undefined,
  );
  const [mediaAbierta, setMediaAbierta] = useState<Set<string>>(new Set());
  const [mediaAmpliada, setMediaAmpliada] = useState<MediaEjercicio | null>(null);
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
        const previa = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);
        for (let numeroSerie = 1; numeroSerie <= ej.series; numeroSerie++) {
          const previaSerie = previa?.series.find((s) => s.numeroSerie === numeroSerie);
          iniciales[`${ej.id}-${numeroSerie}`] = {
            peso: previaSerie ? String(previaSerie.peso) : "",
            repeticiones: String(previaSerie?.repeticiones ?? ej.repeticiones),
          };
        }
      }
    }
    return iniciales;
  });

  function actualizarValor(clave: string, campo: "peso" | "repeticiones", valor: string) {
    setValores((prev) => ({
      ...prev,
      [clave]: { ...prev[clave], [campo]: valor },
    }));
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

  function toggleMedia(ejercicioId: string) {
    setMediaAbierta((prev) => {
      const next = new Set(prev);
      if (next.has(ejercicioId)) next.delete(ejercicioId);
      else next.add(ejercicioId);
      return next;
    });
  }

  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!mediaAmpliada) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMediaAmpliada(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mediaAmpliada]);

  return (
    <>
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="fecha" value={fecha} />

      {plan
        .filter((bloque) => bloque.ejercicios.length > 0)
        .map((bloque) => (
          <div key={bloque.id} className="flex flex-col gap-3">
            <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-blue-light">{bloque.nombre}</h3>

            {bloque.ejercicios.map((ej) => {
              return (
                <fieldset key={ej.id} className="flex flex-col gap-3 rounded-md bg-surface-high p-4">
                  <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
                  <legend className="flex w-full flex-col gap-1 px-1 font-bold text-ink">
                    <span className="flex items-center gap-2">
                      <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
                      <span className={claseTamanioNombre(ej.nombre)}>{ej.nombre}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs font-normal normal-case text-muted">
                        {ej.series}x{ej.repeticiones}
                      </span>
                      {ej.media.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleMedia(ej.id)}
                          className="flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:text-ink"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          {mediaAbierta.has(ej.id) ? "Ocultar ejemplo" : "Ver ejemplo"}
                        </button>
                      )}
                    </span>
                  </legend>

                  {ej.observaciones && (
                    <p className="flex items-start gap-1.5 px-1 text-sm italic text-blue-light">
                      <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {ej.observaciones}
                    </p>
                  )}

                  {mediaAbierta.has(ej.id) && (
                    <div className="scroll-blue flex gap-2 overflow-x-auto">
                      {ej.media.map((m) => (
                        <button
                          type="button"
                          key={m.id}
                          onClick={() => setMediaAmpliada(m)}
                          aria-label={`Ver ${ej.nombre} a pantalla completa`}
                          className="hover-media relative h-40 w-40 shrink-0 overflow-hidden rounded-md bg-surface"
                        >
                          {m.tipo === "imagen" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.url} alt={ej.nombre} className="h-full w-full object-cover" />
                          ) : (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={`https://img.youtube.com/vi/${m.url}/hqdefault.jpg`}
                                alt={ej.nombre}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-night/70 text-ink">
                                <Play className="h-3 w-3" fill="currentColor" />
                              </span>
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {Array.from({ length: ej.series }, (_, idx) => {
                      const numeroSerie = idx + 1;
                      const clave = `${ej.id}-${numeroSerie}`;
                      const valor = valores[clave] ?? { peso: "", repeticiones: "" };

                      return (
                        <div key={numeroSerie} className="flex items-center gap-2">
                          <span className="w-14 shrink-0 text-xs font-bold uppercase tracking-wide text-muted">
                            Serie {numeroSerie}
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.5"
                            min="0"
                            name={`peso-${ej.id}-${numeroSerie}`}
                            value={valor.peso}
                            onChange={(e) => actualizarValor(clave, "peso", e.target.value)}
                            placeholder="kg"
                            className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                          />
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            name={`reps-${ej.id}-${numeroSerie}`}
                            value={valor.repeticiones}
                            onChange={(e) => actualizarValor(clave, "repeticiones", e.target.value)}
                            placeholder="reps"
                            className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
                          />
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>
        ))}

      {state?.ok === false && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-blue py-3 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dumbbell className="h-4 w-4" />}
        {sesion ? "Actualizar entrenamiento" : "Terminar entrenamiento"}
      </button>
    </form>

    <AnimatePresence>
      {mostrarToast && (
        <SuccessToast
          titulo="¡Entrenamiento terminado!"
          descripcion={sesion ? "Actualizamos tus datos de hoy." : "Sumaste un entrenamiento más a tu racha."}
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
            {mediaAmpliada.tipo === "imagen" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mediaAmpliada.url}
                alt=""
                className="max-h-[85vh] max-w-full rounded-md object-contain"
              />
            ) : (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${mediaAmpliada.url}?autoplay=1&rel=0`}
                title="Video de ejemplo"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="aspect-video h-[70vh] max-h-[85vh] w-[90vw] max-w-3xl rounded-md"
              />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
