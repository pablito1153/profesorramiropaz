"use client";

import { useMemo, useState } from "react";
import { ChevronDown, CircleHelp, Moon, Smartphone } from "lucide-react";
import type { BloquePlanificado, SesionRegistrada } from "@/lib/rutinas";
import { DESCRIPCION_RPE } from "@/lib/rpe";
import { formatearRepeticiones, unidadCorta } from "@/lib/repeticiones";
import { CaraRpe } from "@/components/CaraRpe";
import { IconoBloque } from "@/components/IconoBloque";
import { ModalDemoEjercicio, type DemoEjercicio } from "../../constructor/ModalDemoEjercicio";
import { ModalVistaPreviaDia } from "../../constructor/ModalVistaPreviaDia";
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
  const [vistaPreviaAbierta, setVistaPreviaAbierta] = useState(false);
  const titulo = `Semana ${dia.numeroSemana} · Día ${dia.numeroDia}${dia.nombre ? ` · ${dia.nombre}` : ""}`;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      {selectorDia}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="px-1 font-bold text-ink">
          Semana {dia.numeroSemana} · Día {dia.numeroDia}
          {dia.nombre && <span className="ml-2 text-blue-light">{dia.nombre}</span>}
        </h3>
        {bloquesConContenido.length > 0 && (
          <button
            type="button"
            onClick={() => setVistaPreviaAbierta(true)}
            title="Ver cómo le queda el día al alumno"
            className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Vista previa
          </button>
        )}
      </div>

      <ModalVistaPreviaDia
        abierto={vistaPreviaAbierta}
        titulo={titulo}
        plan={plan}
        catalogo={catalogo}
        onCerrar={() => setVistaPreviaAbierta(false)}
      />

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
                    <div key={ej.id} className="flex flex-col items-center gap-3 rounded-md bg-surface-high p-4">
                      <div className="flex flex-col items-center gap-1">
                        <span className="flex items-center justify-center gap-2 text-center text-base font-bold text-ink sm:text-lg">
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
                            unidadTiempo: ej.unidadTiempo,
                            alFallo: ej.alFallo,
                          })}{" "}
                          objetivo
                        </span>
                      </div>

                      {registrado && registrado.series.length > 0 ? (
                        <>
                          {/* Una caja por serie CARGADA (no por serie planificada):
                              si el plan pedía 4 y cargó 3, se ven 3. El tope de
                              ancho es para que dos series se vean como dos cajas
                              y no como dos cajones estirados a media pantalla. */}
                          <div className="grid w-full justify-center gap-2 [grid-template-columns:repeat(auto-fit,minmax(6rem,11rem))]">
                            {registrado.series.map((s) => (
                              <span
                                key={s.numeroSerie}
                                className="rounded-md border border-surface-high bg-surface px-3 py-2 text-center text-sm text-body"
                              >
                                {registrado.sinPeso ? "" : `${s.peso}kg × `}
                                {s.repeticiones}
                                {unidadCorta(registrado)}
                              </span>
                            ))}
                          </div>
                          {registrado.rpe != null && (
                            <p className="flex items-center justify-center gap-1.5 text-sm text-muted">
                              <CaraRpe valor={registrado.rpe} className="h-5 w-5 shrink-0" />
                              RPE <span className="font-bold text-blue-light">{registrado.rpe}</span>/10 ·{" "}
                              {DESCRIPCION_RPE[registrado.rpe]}
                            </p>
                          )}
                          {registrado.comentario && (
                            <p className="max-w-prose text-center text-sm italic text-body">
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
        <div className="flex flex-col items-center gap-1.5 rounded-lg bg-surface p-5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Cómo se sintió ese día</span>
          <p className="max-w-prose text-center text-lg italic text-body">{sesion.comentario}</p>
        </div>
      )}

      <ModalDemoEjercicio demo={demo} onCerrar={() => setDemo(null)} />
    </div>
  );
}
