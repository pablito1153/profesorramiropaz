"use client";

import { CheckCircle2, Dumbbell, Eye, Repeat } from "lucide-react";
import type { BloquePlanificado, SesionRegistrada } from "@/lib/rutinas";
import { claseTamanioNombre } from "@/lib/texto";
import { agruparPorSerie } from "@/lib/drop-set";
import { formatearRepeticiones, formatearValorRegistrado } from "@/lib/repeticiones";
import { AcordeonBloques, BloqueDesplegable } from "@/components/AcordeonBloques";
import { agruparEnCorridas, nombreDeGrupo } from "@/lib/agrupamiento";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { esCronometrada, etiquetaBloque } from "@/lib/bloques-cronometrados";
import { ResultadoBloqueCronometrado } from "@/components/ResultadoBloqueCronometrado";
import { ResumenDia } from "@/components/ResumenDia";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";

/**
 * Vista de solo lectura del plan de un día que no es hoy (ayer o mañana,
 * o cualquier otro día de la semana visible). A diferencia del día actual
 * (ver RegistrarEntrenamiento), acá el detalle es mínimo: nombre y
 * series/peso/repeticiones nomás, sin video, observaciones, RPE ni
 * comentarios — esos solo tienen sentido mientras se está entrenando el
 * día en curso. El alumno puede ver los ejercicios planificados y, si ya
 * pasó y quedó registrado, lo que hizo, pero no hay inputs ni botón de
 * guardar: la carga/edición está reservada al día actual.
 */
export function PlanSoloLectura({
  plan,
  sesion,
  celeste = false,
}: {
  plan: BloquePlanificado[];
  sesion: SesionRegistrada;
  /** Permite adaptar la paleta cuando se muestra fuera del plan actual. */
  celeste?: boolean;
}) {
  const acento = celeste ? "text-celeste-light" : "text-blue-light";

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Eye className="h-3.5 w-3.5" />
        Completado, solo lectura
      </p>

      {sesion && <ResumenDia sesion={sesion} acento={acento} fondo={celeste ? "bg-celeste/25" : "bg-blue/15"} />}

      <AcordeonBloques>
        {plan
          .filter((bloque) => bloque.ejercicios.length > 0)
          .map((bloque, indice, bloques) => (
            <BloqueDesplegable
              key={bloque.id}
              id={bloque.id}
              nombre={bloque.nombre}
              detalle={
                esCronometrada(bloque.modalidad)
                  ? etiquetaBloque(bloque, bloque.ejercicios)
                  : `${bloque.ejercicios.length} ${bloque.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`
              }
              acento={acento}
              fondoIcono={celeste ? "bg-celeste/25" : "bg-blue/20"}
              style={estiloGradienteTarjeta(indice, bloques.length, celeste ? RGB_CELESTE : undefined)}
            >
              {esCronometrada(bloque.modalidad) ? (
                <>
                  <AvisoDelProfe rutinaBloqueId={bloque.id} conSugerencia={false} />
                  <ResultadoBloqueCronometrado
                    registro={sesion?.bloques.find((b) => b.rutinaBloqueId === bloque.id) ?? null}
                    acento={acento}
                  />
                </>
              ) : agruparEnCorridas(bloque.ejercicios).map((corrida) => {
                const tarjetas = corrida.map((ej) => {
                  const previa = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);

                  return (
                    <div key={ej.id} className="flex flex-col gap-2 rounded-md bg-surface-high p-4">
                      <div className="flex items-center gap-2 px-1 font-bold text-ink">
                        <Dumbbell className={`h-4 w-4 shrink-0 ${acento}`} />
                        <span className={claseTamanioNombre(ej.nombre)}>{ej.nombre}</span>
                        <span className="ml-auto text-xs font-normal normal-case text-muted">
                          {formatearRepeticiones(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                            unidadTiempo: ej.unidadTiempo,
                            alFallo: ej.alFallo,
                            bajadas: ej.bajadas,
                          })}
                        </span>
                      </div>

                      <AvisoDelProfe rutinaEjercicioId={ej.id} conSugerencia={false} />

                      {previa ? (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {agruparPorSerie(previa.series).map(({ numeroSerie, tramos }) =>
                              tramos.length > 1 ? (
                                // Drop set: la serie ocupa todo el ancho, con sus bajadas en fila.
                                <div
                                  key={numeroSerie}
                                  className="col-span-full flex flex-col items-center gap-1 rounded-md bg-surface p-2.5"
                                >
                                  <span className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                                    <CheckCircle2 className={`h-3 w-3 shrink-0 ${acento}`} />
                                    Serie {numeroSerie} · drop set
                                  </span>
                                  <span className="flex flex-wrap items-baseline justify-center gap-x-1.5 text-ink">
                                    {tramos.map((s, i) => (
                                      <span key={s.bajada ?? i} className="flex items-baseline gap-1">
                                        {i > 0 && <span className={`text-sm ${acento}`}>→</span>}
                                        <span className={`text-base font-extrabold ${s.peso === null ? "text-muted" : ""}`}>
                                          {s.peso === null ? "Sin kg" : `${s.peso}kg`}
                                        </span>
                                        <span className="text-xs text-muted">
                                          × {formatearValorRegistrado(s.repeticiones, previa)}
                                        </span>
                                      </span>
                                    ))}
                                  </span>
                                </div>
                              ) : (
                                tramos.map((s) => (
                                  <div
                                    key={numeroSerie}
                                    className="flex flex-col items-center gap-1 rounded-md bg-surface p-2.5"
                                  >
                                    <span className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                                      <CheckCircle2 className={`h-3 w-3 shrink-0 ${acento}`} />
                                      Serie {s.numeroSerie}
                                    </span>
                                    {previa.sinPeso ? (
                                      <span className="text-lg font-extrabold text-ink">
                                        {formatearValorRegistrado(s.repeticiones, previa)}
                                      </span>
                                    ) : (
                                      <>
                                        <span className={`text-lg font-extrabold ${s.peso === null ? "text-muted" : "text-ink"}`}>
                                          {s.peso === null ? "Sin kg" : `${s.peso}kg`}
                                        </span>
                                        <span className="text-xs text-muted">
                                          × {formatearValorRegistrado(s.repeticiones, previa)}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                ))
                              ),
                            )}
                          </div>
                        ) : (
                          <p className="text-sm text-muted">No registraste este entrenamiento.</p>
                        )}
                    </div>
                  );
                });

                if (corrida.length === 1) return tarjetas[0];

                return (
                  <div
                    key={corrida[0].id}
                    className={`flex flex-col gap-2 rounded-md border p-2 ${
                      celeste ? "border-celeste-light/40 bg-celeste-light/5" : "border-blue-light/40 bg-blue-light/5"
                    }`}
                  >
                    <span className={`flex items-center gap-1.5 px-1 text-[0.65rem] font-bold uppercase tracking-wide ${acento}`}>
                      <Repeat className="h-3 w-3" />
                      {nombreDeGrupo(corrida.length)} · alternados
                    </span>
                    {tarjetas}
                  </div>
                );
              })}
            </BloqueDesplegable>
          ))}
      </AcordeonBloques>
    </div>
  );
}
