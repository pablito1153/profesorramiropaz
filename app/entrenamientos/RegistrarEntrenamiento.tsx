"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, ChevronDown, Dumbbell, History, Loader2, X } from "lucide-react";
import type { BloquePlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import {
  aSegundos,
  etiquetaColumnaCarga,
  formatearObjetivo,
  partirTiempo,
  repeticionesDeLaSerie,
} from "@/lib/repeticiones";
import { CampoCargaSerie, SERIE_VACIA, type ValorSerie } from "./CampoCargaSerie";
import { claseTamanioNombre } from "@/lib/texto";
import { fechaCorta } from "@/lib/fecha";
import { agruparEnCorridas } from "@/lib/agrupamiento";
import { IconoBloque } from "@/components/IconoBloque";
import { SuccessToast } from "@/components/SuccessToast";
import { CarruselDemo } from "@/components/CarruselDemo";
import { BloqueRpe } from "@/components/BloqueRpe";
import { GrupoAlternado } from "./GrupoAlternado";
import { guardarSesionAction, type GuardarSesionState } from "./actions";

export function RegistrarEntrenamiento({
  diaId,
  plan,
  ultimosRegistros,
  vistaPrevia = false,
}: {
  diaId: string;
  plan: BloquePlanificado[];
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  /**
   * Modo mirador: el profe viendo desde el admin cómo le queda el día al
   * alumno. Se renderiza exactamente lo mismo (por eso el preview no se puede
   * despegar de la realidad: es la realidad), pero envuelto en un fieldset
   * deshabilitado y sin `action`, así no hay forma de guardar una sesión a
   * nombre del alumno desde acá.
   */
  vistaPrevia?: boolean;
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
  const [valores, setValores] = useState<Record<string, ValorSerie>>(() => {
    const iniciales: Record<string, ValorSerie> = {};
    for (const bloque of plan) {
      for (const ej of bloque.ejercicios) {
        const porTiempo = ej.tipoMedida === "tiempo";
        for (let numeroSerie = 1; numeroSerie <= ej.series; numeroSerie++) {
          // Al fallo el objetivo no es un número: arranca vacío para que el
          // alumno escriba lo que le salió, sin un valor sugerido que copiar.
          const objetivo = ej.alFallo ? null : repeticionesDeLaSerie(ej.repeticiones, numeroSerie);
          const duracion = objetivo === null ? null : partirTiempo(aSegundos(objetivo, ej.unidadTiempo));
          iniciales[`${ej.id}-${numeroSerie}`] = {
            peso: "",
            repeticiones: objetivo === null || porTiempo ? "" : String(objetivo),
            minutos: duracion && porTiempo ? String(duracion.minutos) : "",
            segundos: duracion && porTiempo ? String(duracion.segundos) : "",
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

  function actualizarValor(clave: string, campo: keyof ValorSerie, valor: string) {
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
      if (e.key !== "Escape") return;
      // En captura y frenando la propagación: en la vista previa del profe esta
      // pantalla vive adentro de otro modal que también cierra con Escape, y si
      // el evento sigue viaje se cierran los dos de un saque — el profe pierde
      // la vista previa entera por cerrar un video.
      e.stopPropagation();
      setMediaAmpliada(null);
    }
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      focoPrevioRef.current?.focus();
    };
  }, [mediaAmpliada]);

  const contenido = (
    <>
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
              {agruparEnCorridas(bloque.ejercicios).map((corrida) => {
                if (corrida.length > 1) {
                  return (
                    <GrupoAlternado
                      key={corrida[0].id}
                      grupo={corrida}
                      ultimosRegistros={ultimosRegistros}
                      valores={valores}
                      detalleEjercicio={detalleEjercicio}
                      comentariosAbiertos={comentariosAbiertos}
                      onCambiarValor={actualizarValor}
                      onCambiarDetalle={actualizarDetalle}
                      onToggleComentario={toggleComentario}
                      onAmpliarMedia={(media, nombreEjercicio, disparador) => {
                        focoPrevioRef.current = disparador;
                        setMediaAmpliada({ media, nombreEjercicio });
                      }}
                    />
                  );
                }

                const ej = corrida[0];
                const ultimoRegistro = ultimosRegistros[ej.ejercicioId];
                const detalle = detalleEjercicio[ej.id] ?? { rpe: 5, comentario: "" };

                return (
                  <fieldset key={ej.id} className="flex flex-col gap-3 rounded-md bg-surface-high p-4">
                    <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
                    <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
                    <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
                    {/* Siempre "segundos", nunca la unidad del plan: los campos
                        de duración mandan el total en segundos aunque el
                        ejercicio se haya planificado en minutos hace tiempo. */}
                    <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
                    <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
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
                    <CarruselDemo
                      media={ej.media}
                      nombreEjercicio={ej.nombre}
                      onAmpliar={(media, disparador) => {
                        focoPrevioRef.current = disparador;
                        setMediaAmpliada({ media, nombreEjercicio: ej.nombre });
                      }}
                    />

                    {/* 3. Series: tabla con serie, repeticiones, kg de la última vez (referencia) y kg de hoy (editable) */}
                    <div className="flex flex-col gap-2">
                      <span className="flex items-center gap-1.5 px-1 text-xs font-normal uppercase tracking-wide text-muted">
                        <span className="text-yellow-400">
                          Objetivo:{" "}
                          {formatearObjetivo(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                            unidadTiempo: ej.unidadTiempo,
                            alFallo: ej.alFallo,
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
                      {/* Por tiempo la columna de carga lleva dos casilleros, así
                          que se le da más lugar que a un campo de repeticiones. */}
                      <div
                        className={`grid items-center gap-x-2 gap-y-2 rounded-md bg-surface p-3 ${
                          ej.tipoMedida === "tiempo"
                            ? "grid-cols-[0.5fr_1.5fr_0.8fr_0.9fr]"
                            : "grid-cols-[0.6fr_0.8fr_1fr_1fr]"
                        }`}
                      >
                        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                          Serie
                        </span>
                        <span className="text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                          {etiquetaColumnaCarga({ tipoMedida: ej.tipoMedida, unidadTiempo: ej.unidadTiempo })}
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
                          const valor = valores[clave] ?? SERIE_VACIA;
                          const pesoAnterior = ultimoRegistro?.series.find((s) => s.numeroSerie === numeroSerie)?.peso;

                          return (
                            <div key={numeroSerie} className="contents">
                              <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-md bg-blue text-sm font-bold text-ink">
                                {numeroSerie}
                              </span>
                              <CampoCargaSerie
                                ejercicio={ej}
                                valor={valor}
                                clave={clave}
                                numeroSerie={numeroSerie}
                                etiquetaSerie="serie"
                                onCambiar={actualizarValor}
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

                    {/* 4. RPE y 5. Comentarios del alumno para este ejercicio */}
                    <BloqueRpe
                      ejercicioId={ej.id}
                      rpe={detalle.rpe}
                      comentario={detalle.comentario}
                      comentarioAbierto={comentariosAbiertos.has(ej.id)}
                      onCambiarRpe={(valor) => actualizarDetalle(ej.id, "rpe", valor)}
                      onCambiarComentario={(valor) => actualizarDetalle(ej.id, "comentario", valor)}
                      onToggleComentario={() => toggleComentario(ej.id)}
                    />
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
    </>
  );

  return (
    <>
    {vistaPrevia ? (
      <fieldset disabled className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        {contenido}
      </fieldset>
    ) : (
      <form action={action} className="flex flex-col gap-4">
        {contenido}
      </form>
    )}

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
