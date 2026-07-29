"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, CircleHelp, Dumbbell, MessageSquare, Moon } from "lucide-react";
import type { BloquePlanificado, SesionRegistrada } from "@/lib/rutinas";
import { DESCRIPCION_RPE } from "@/lib/rpe";
import { formatearRepeticiones } from "@/lib/repeticiones";
import { CaraRpe } from "@/components/CaraRpe";
import { IconoBloque } from "@/components/IconoBloque";
import { ModalDemoEjercicio, type DemoEjercicio } from "../../constructor/ModalDemoEjercicio";
import type { Ejercicio } from "../../constructor/tipos";
import type { DiaAdmin } from "@/lib/rutina-admin";

/**
 * Vista de solo lectura para un día puntual: lo planificado contra lo que
 * el alumno efectivamente cargó desde su propia app (peso/reps por serie,
 * RPE, comentario por ejercicio, y cómo se sintió ese día). Es el modo por
 * defecto del panel de admin — "control", para chequear el rendimiento sin
 * arriesgarse a tocar la rutina sin querer; el modo edición (ConstructorRutina)
 * se activa aparte.
 *
 * Los bloques arrancan abiertos (a diferencia del lado del alumno): acá el
 * objetivo principal de entrar es justamente revisar el rendimiento, así que
 * conviene verlo todo de una y poder colapsar lo que ya se revisó.
 */
export function ControlDia({
  dia,
  plan,
  sesion,
  catalogo,
  selectorDia,
}: {
  dia: DiaAdmin;
  plan: BloquePlanificado[];
  sesion?: SesionRegistrada;
  catalogo: Ejercicio[];
  selectorDia?: React.ReactNode;
}) {
  const bloquesConContenido = plan.filter((b) => b.ejercicios.length > 0);
  const mediaPorEjercicio = useMemo(() => new Map(catalogo.map((e) => [e.id, e.media])), [catalogo]);
  const [demo, setDemo] = useState<DemoEjercicio>(null);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      {selectorDia}

      <h3 className="px-1 font-bold text-ink">
        Semana {dia.numeroSemana} · Día {dia.numeroDia}
        {dia.nombre && <span className="ml-2 text-blue-light">{dia.nombre}</span>}
      </h3>

      {bloquesConContenido.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Moon className="h-4 w-4" />
          </span>
          <p className="text-sm text-body">No hay rutina cargada para este día.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {bloquesConContenido.map((bloque) => (
            <details key={bloque.id} open className="group rounded-lg bg-surface p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-1 py-1">
                <span className="flex items-center gap-2">
                  <IconoBloque nombre={bloque.nombre} className="h-8 w-8 shrink-0 text-blue-light group-open:hidden" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-blue-light">{bloque.nombre}</h4>
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>

              <div className="flex flex-col gap-2 pt-3">
                {bloque.ejercicios.map((ej) => {
                  const registrado = sesion?.ejercicios.find((e) => e.rutinaEjercicioId === ej.id);
                  const media = mediaPorEjercicio.get(ej.ejercicioId) ?? [];

                  return (
                    <div key={ej.id} className="flex flex-col gap-2 rounded-md bg-surface-high p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-bold text-ink">
                          <Dumbbell className="h-4 w-4 shrink-0 text-blue-light" />
                          {ej.nombre}
                          {media.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDemo({ nombre: ej.nombre, media })}
                              aria-label={`Ver demostración de ${ej.nombre}`}
                              className="shrink-0 text-muted transition-colors hover:text-blue-light"
                            >
                              <CircleHelp className="h-4 w-4" />
                            </button>
                          )}
                        </span>
                        <span className="text-xs text-muted">
                          {formatearRepeticiones(ej.series, ej.repeticiones, {
                            porLado: ej.porLado,
                            tipoMedida: ej.tipoMedida,
                          })}{" "}
                          objetivo
                        </span>
                      </div>

                      {registrado && registrado.series.length > 0 ? (
                        <>
                          <div className="flex flex-wrap gap-1.5">
                            {registrado.series.map((s) => (
                              <span
                                key={s.numeroSerie}
                                className="flex items-center gap-1 rounded-md bg-surface px-2.5 py-1 text-xs text-body"
                              >
                                <CheckCircle2 className="h-3 w-3 text-blue-light" />
                                {registrado.sinPeso ? "" : `${s.peso}kg × `}
                                {s.repeticiones}
                                {registrado.tipoMedida === "tiempo" ? "s" : ""}
                              </span>
                            ))}
                          </div>
                          {registrado.rpe != null && (
                            <p className="flex items-center gap-1.5 text-xs text-muted">
                              <CaraRpe valor={registrado.rpe} className="h-5 w-5 shrink-0" />
                              RPE <span className="font-bold text-blue-light">{registrado.rpe}</span>/10 ·{" "}
                              {DESCRIPCION_RPE[registrado.rpe]}
                            </p>
                          )}
                          {registrado.comentario && (
                            <p className="flex items-start gap-1.5 text-sm italic text-body">
                              <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-light" />
                              {registrado.comentario}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-xs text-muted">Todavía no registró este ejercicio.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
        </div>
      )}

      {sesion?.comentario && (
        <div className="flex flex-col gap-1.5 rounded-lg bg-surface p-4">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Cómo se sintió ese día</span>
          <p className="text-sm text-body">{sesion.comentario}</p>
        </div>
      )}

      <ModalDemoEjercicio demo={demo} onCerrar={() => setDemo(null)} />
    </div>
  );
}
