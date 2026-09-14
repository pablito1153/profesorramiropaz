"use client";

import { ChevronDown, CheckCircle2, Dumbbell, Eye, Repeat } from "lucide-react";
import type { BloquePlanificado, SesionRegistrada } from "@/lib/rutinas";
import { claseTamanioNombre } from "@/lib/texto";
import { formatearRepeticiones, formatearValorRegistrado } from "@/lib/repeticiones";
import { IconoBloque } from "@/components/IconoBloque";
import { agruparEnCorridas, nombreDeGrupo } from "@/lib/agrupamiento";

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
}: {
  plan: BloquePlanificado[];
  sesion: SesionRegistrada;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Eye className="h-3.5 w-3.5" />
        Completado, solo lectura
      </p>

      {plan
        .filter((bloque) => bloque.ejercicios.length > 0)
        .map((bloque, indice) => (
          <details
            key={bloque.id}
            name="bloques-dia"
            className="group relative overflow-hidden rounded-lg bg-surface p-3"
          >
            {/* Mismo gradiente radial (alternado por índice) que las tarjetas de objetivo de Nutrición — ver app/nutricion/BibliotecaNutricion.tsx. */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 opacity-80 ${
                indice % 2 === 0
                  ? "bg-[radial-gradient(circle_at_90%_10%,rgb(201_23_37_/_32%),transparent_55%)]"
                  : "bg-[radial-gradient(circle_at_10%_90%,rgb(237_100_110_/_22%),transparent_58%)]"
              }`}
            />
            <summary className="relative flex cursor-pointer list-none items-center justify-between gap-2 px-1 py-1">
              <span className="flex items-center gap-2">
                <IconoBloque nombre={bloque.nombre} className="h-8 w-8 shrink-0 text-blue-light group-open:hidden" />
                <h3 className="text-xs font-bold uppercase tracking-wide text-body">{bloque.nombre}</h3>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>

            <div className="relative flex flex-col gap-3 pt-3">
              {agruparEnCorridas(bloque.ejercicios).map((corrida) => {
                const tarjetas = corrida.map((ej) => {
                  const previa = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);

                  return (
                    <div key={ej.id} className="flex flex-col gap-2 rounded-md bg-surface-high p-4">
                      <div className="flex items-center gap-2 px-1 font-bold text-ink">
                        <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
                        <span className={claseTamanioNombre(ej.nombre)}>{ej.nombre}</span>
                        <span className="ml-auto text-xs font-normal normal-case text-muted">
                          {formatearRepeticiones(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                            unidadTiempo: ej.unidadTiempo,
                            alFallo: ej.alFallo,
                          })}
                        </span>
                      </div>

                      {previa ? (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {previa.series.map((s) => (
                              <div
                                key={s.numeroSerie}
                                className="flex flex-col items-center gap-1 rounded-md bg-surface p-2.5"
                              >
                                <span className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                                  <CheckCircle2 className="h-3 w-3 shrink-0 text-blue-light" />
                                  Serie {s.numeroSerie}
                                </span>
                                {previa.sinPeso ? (
                                  <span className="text-lg font-extrabold text-ink">
                                    {formatearValorRegistrado(s.repeticiones, previa)}
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-lg font-extrabold text-ink">{s.peso}kg</span>
                                    <span className="text-xs text-muted">
                                      × {formatearValorRegistrado(s.repeticiones, previa)}
                                    </span>
                                  </>
                                )}
                              </div>
                            ))}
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
                    className="flex flex-col gap-2 rounded-md border border-blue-light/40 bg-blue-light/5 p-2"
                  >
                    <span className="flex items-center gap-1.5 px-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">
                      <Repeat className="h-3 w-3" />
                      {nombreDeGrupo(corrida.length)} · alternados
                    </span>
                    {tarjetas}
                  </div>
                );
              })}
            </div>
          </details>
        ))}
    </div>
  );
}
