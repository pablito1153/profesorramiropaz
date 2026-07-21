"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Dumbbell, Eye, HelpCircle, Play, PlayCircle, X } from "lucide-react";
import type { BloquePlanificado, MediaEjercicio, SesionRegistrada } from "@/lib/rutinas";
import { claseTamanioNombre } from "@/lib/texto";

/**
 * Vista de solo lectura del plan de un día que no es hoy (ayer o mañana,
 * o cualquier otro día de la semana visible). El alumno puede ver los
 * ejercicios planificados y, si ya pasó y quedó registrado, lo que hizo,
 * pero no hay inputs ni botón de guardar: la carga/edición está
 * reservada al día actual (ver EntrenamientoDashboard).
 */
export function PlanSoloLectura({
  plan,
  sesion,
  esFuturo,
}: {
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  esFuturo: boolean;
}) {
  const [mediaAbierta, setMediaAbierta] = useState<Set<string>>(new Set());
  const [mediaAmpliada, setMediaAmpliada] = useState<MediaEjercicio | null>(null);
  const prefersReducedMotion = useReducedMotion();

  function toggleMedia(ejercicioId: string) {
    setMediaAbierta((prev) => {
      const next = new Set(prev);
      if (next.has(ejercicioId)) next.delete(ejercicioId);
      else next.add(ejercicioId);
      return next;
    });
  }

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
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          <Eye className="h-3.5 w-3.5" />
          {esFuturo ? "Vista previa, todavía no llegó este día" : "Solo lectura, ya pasó este día"}
        </p>

        {plan
          .filter((bloque) => bloque.ejercicios.length > 0)
          .map((bloque) => (
            <div key={bloque.id} className="flex flex-col gap-3">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wide text-blue-light">{bloque.nombre}</h3>

              {bloque.ejercicios.map((ej) => {
                const previa = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);

                return (
                  <div key={ej.id} className="flex flex-col gap-3 rounded-md bg-surface-high p-4">
                    <div className="flex flex-col gap-1 px-1 font-bold text-ink">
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
                    </div>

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

                    {!esFuturo &&
                      (previa ? (
                        <div className="flex flex-col gap-1.5">
                          {previa.series.map((s) => (
                            <div key={s.numeroSerie} className="flex items-center gap-2 text-sm">
                              <span className="w-14 shrink-0 text-xs font-bold uppercase tracking-wide text-muted">
                                Serie {s.numeroSerie}
                              </span>
                              <span className="flex items-center gap-1.5 text-ink">
                                <CheckCircle2 className="h-3.5 w-3.5 text-blue-light" />
                                {s.peso}kg × {s.repeticiones}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted">No registraste este entrenamiento.</p>
                      ))}
                  </div>
                );
              })}
            </div>
          ))}
      </div>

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
