"use client";

import { useState } from "react";
import { Archive, ChevronDown } from "lucide-react";
import type { EntrenamientoDia, PeriodoArchivadoAlumno } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { PlanSoloLectura } from "../PlanSoloLectura";

/**
 * Los períodos de entrenamiento ya cerrados, del más nuevo al más viejo: cada
 * uno se despliega en sus semanas y, tocando un día completado, muestra lo que
 * el alumno hizo ese día (el mismo `PlanSoloLectura` del día completado, en
 * celeste). Los datos ya los traía `getPeriodosArchivadosAlumno`; hasta el
 * 2026-09-24 ninguna pantalla los mostraba.
 */
export function PeriodosAnteriores({ periodos }: { periodos: PeriodoArchivadoAlumno[] }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  if (periodos.length === 0) return null;

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(0, 3, RGB_CELESTE)}>
      <div className="flex items-center gap-2">
        <Archive className="h-5 w-5 text-celeste-light" />
        <h2 className="text-lg font-bold text-ink">Períodos anteriores</h2>
      </div>

      <div className="flex flex-col gap-2">
        {periodos.map((periodo) => {
          const dias = periodo.semanas.flatMap((s) => s.dias);
          const completados = dias.filter((d) => d.sesion).length;
          const estaAbierto = abierto === periodo.id;
          return (
            <div key={periodo.id} className="rounded-lg bg-surface-high">
              <button
                type="button"
                aria-expanded={estaAbierto}
                onClick={() => setAbierto(estaAbierto ? null : periodo.id)}
                className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-bold text-ink">Período {periodo.numero}</span>
                  <span className="text-xs text-muted">
                    {periodo.inicio && periodo.fin ? `${fechaCorta(periodo.inicio)} al ${fechaCorta(periodo.fin)} · ` : ""}
                    {completados} de {dias.length} días completados
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${estaAbierto ? "rotate-180" : ""}`}
                />
              </button>
              {estaAbierto && <DetallePeriodo periodo={periodo} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DetallePeriodo({ periodo }: { periodo: PeriodoArchivadoAlumno }) {
  const [diaElegido, setDiaElegido] = useState<EntrenamientoDia | null>(null);

  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      {periodo.mensaje && (
        <p className="rounded-md border-l-2 border-celeste-light/60 bg-celeste/10 px-3 py-2 text-sm italic text-body">
          {periodo.mensaje}
        </p>
      )}
      {periodo.semanas.map((semana) => (
        <div key={semana.numeroSemana} className="flex flex-col gap-1.5">
          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-muted">Semana {semana.numeroSemana}</p>
          <div className="flex flex-wrap gap-1.5">
            {semana.dias.map((dia) => {
              const elegido = diaElegido?.id === dia.id;
              return (
                <button
                  key={dia.id}
                  type="button"
                  disabled={!dia.sesion}
                  aria-pressed={elegido}
                  onClick={() => setDiaElegido(elegido ? null : dia)}
                  title={dia.sesion ? undefined : "No lo completaste"}
                  className={`rounded-md px-3 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    elegido
                      ? "bg-celeste text-ink"
                      : dia.sesion
                        ? "bg-celeste/20 text-celeste-light hover:bg-celeste/30"
                        : "bg-surface text-muted"
                  }`}
                >
                  Día {dia.numeroDia}
                  {dia.nombre ? ` · ${dia.nombre}` : ""}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {diaElegido?.sesion && <PlanSoloLectura plan={diaElegido.bloques} sesion={diaElegido.sesion} celeste />}
    </div>
  );
}
