"use client";

import { ChevronDown, CheckCircle2, Dumbbell, Eye } from "lucide-react";
import type { BloquePlanificado, SesionRegistrada } from "@/lib/rutinas";
import { claseTamanioNombre } from "@/lib/texto";
import { formatearRepeticiones } from "@/lib/repeticiones";
import { IconoBloque } from "@/components/IconoBloque";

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
        .map((bloque) => (
          <details key={bloque.id} className="group rounded-lg bg-surface p-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-1 py-1">
              <span className="flex items-center gap-2">
                <IconoBloque nombre={bloque.nombre} className="h-8 w-8 shrink-0 text-blue-light group-open:hidden" />
                <h3 className="text-xs font-bold uppercase tracking-wide text-blue-light">{bloque.nombre}</h3>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>

            <div className="flex flex-col gap-3 pt-3">
              {bloque.ejercicios.map((ej) => {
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
                        })}
                      </span>
                    </div>

                    {previa ? (
                        <div className="flex flex-col gap-1.5">
                          {previa.series.map((s) => (
                            <div key={s.numeroSerie} className="flex items-center gap-2 text-sm">
                              <span className="w-14 shrink-0 text-xs font-bold uppercase tracking-wide text-muted">
                                Serie {s.numeroSerie}
                              </span>
                              <span className="flex items-center gap-1.5 text-ink">
                                <CheckCircle2 className="h-3.5 w-3.5 text-blue-light" />
                                {s.peso}kg × {s.repeticiones}
                                {previa.tipoMedida === "tiempo" ? "s" : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted">No registraste este entrenamiento.</p>
                      )}
                  </div>
                );
              })}
            </div>
          </details>
        ))}
    </div>
  );
}
