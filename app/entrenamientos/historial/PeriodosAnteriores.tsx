"use client";

import { useState } from "react";
import { Archive, CheckCircle2, ChevronDown, MessageSquare } from "lucide-react";
import type { PeriodoArchivadoAlumno } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { PlanSoloLectura } from "../PlanSoloLectura";

/**
 * Los períodos de entrenamiento ya cerrados, uno plegado por período. Adentro,
 * las semanas y días con lo que el alumno registró en cada uno (la misma vista
 * de sólo lectura que ve al abrir un día completado en su panel).
 *
 * Cada período arranca cerrado: esto es archivo, no la pantalla principal.
 */
export function PeriodosAnteriores({ periodos }: { periodos: PeriodoArchivadoAlumno[] }) {
  if (periodos.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted">
        <Archive className="h-4 w-4 text-celeste-light" />
        Períodos anteriores
      </h2>

      <ul className="flex flex-col gap-2">
        {periodos.map((periodo, indice, arr) => (
          <li key={periodo.id}>
            <details
              className="group rounded-lg bg-surface p-4"
              style={estiloGradienteTarjeta(indice, arr.length, RGB_CELESTE)}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                <span className="flex flex-col gap-0.5">
                  <span className="font-bold text-ink">Período {periodo.numero}</span>
                  {periodo.inicio && periodo.fin && (
                    <span className="text-xs text-muted">
                      {fechaCorta(periodo.inicio)} al {fechaCorta(periodo.fin)}
                    </span>
                  )}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>

              <div className="mt-3 flex flex-col gap-4 border-t border-surface-high pt-3">
                {periodo.mensaje && (
                  <p className="flex items-start gap-2 rounded-md bg-surface-high p-3 text-sm italic text-body">
                    <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-celeste-light" />
                    {periodo.mensaje}
                  </p>
                )}

                {periodo.semanas.length === 0 ? (
                  <p className="text-sm text-muted">Este período no llegó a tener días cargados.</p>
                ) : (
                  periodo.semanas.map((semana) => (
                    <div key={semana.numeroSemana} className="flex flex-col gap-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-celeste-light">
                        Semana {semana.numeroSemana}
                      </p>
                      {semana.dias.map((dia) => (
                        <DiaArchivado key={dia.id} dia={dia} />
                      ))}
                    </div>
                  ))
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DiaArchivado({ dia }: { dia: PeriodoArchivadoAlumno["semanas"][number]["dias"][number] }) {
  const [abierto, setAbierto] = useState(false);
  const completado = Boolean(dia.sesion);

  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface-high p-3">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        disabled={!completado}
        aria-expanded={abierto}
        className="flex items-center justify-between gap-2 text-left disabled:cursor-default"
      >
        <span className="flex items-center gap-2 text-sm text-body">
          {completado && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
          <span className={completado ? "font-bold text-ink" : ""}>
            Día {dia.numeroDia}
            {dia.nombre && <span className="font-normal text-muted"> · {dia.nombre}</span>}
          </span>
        </span>
        <span className="shrink-0 text-xs text-muted">
          {completado ? fechaCorta(dia.sesion!.fecha) : "No completado"}
        </span>
      </button>

      {abierto && dia.sesion && <PlanSoloLectura plan={dia.bloques} sesion={dia.sesion} celeste />}
    </div>
  );
}
