"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, Dumbbell, Flame, History, Lock } from "lucide-react";
import type { EntrenamientoDia, PlanAlumno, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { PlanSoloLectura } from "./PlanSoloLectura";
import { RegistrarEntrenamiento } from "./RegistrarEntrenamiento";

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function fechaCorta(fecha: string): string {
  return parsearFecha(fecha).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

const DIAS_AVISO_VENCIMIENTO = 7;

function diasHasta(fecha: string, hoyISO: string): number {
  const MS_POR_DIA = 1000 * 60 * 60 * 24;
  return Math.round((parsearFecha(fecha).getTime() - parsearFecha(hoyISO).getTime()) / MS_POR_DIA);
}

export function EntrenamientoDashboard({
  plan,
  ultimosRegistros,
  periodoInicio,
  periodoFin,
  hoyISO,
}: {
  plan: PlanAlumno;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  periodoInicio: string | null;
  periodoFin: string | null;
  hoyISO: string;
}) {
  const { semanas, rachaActual, sesionesEsteMes } = plan;

  // Busca el primer día pendiente (sin sesión) recorriendo las semanas en
  // orden, y la semana a la que pertenece, para que el acordeón arranque
  // abierto justo en esa semana: si abriéramos siempre semanas[0] pero el
  // primer pendiente vive en la semana 2+ (ej. semana 1 ya completa),
  // quedaría un día seleccionado dentro de una semana colapsada.
  const primerPendiente = useMemo(() => {
    for (const semana of semanas) {
      const dia = semana.dias.find((d) => !d.sesion);
      if (dia) return { diaId: dia.id, numeroSemana: semana.numeroSemana };
    }
    const primeraSemana = semanas[0];
    if (!primeraSemana) return null;
    return { diaId: primeraSemana.dias[0]?.id ?? null, numeroSemana: primeraSemana.numeroSemana };
  }, [semanas]);

  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(primerPendiente?.diaId ?? null);
  const [semanaAbierta, setSemanaAbierta] = useState<number | null>(primerPendiente?.numeroSemana ?? null);

  const diaSeleccionado: EntrenamientoDia | null =
    semanas.flatMap((s) => s.dias).find((d) => d.id === diaSeleccionadoId) ?? null;
  const tienePlanContenido = (diaSeleccionado?.bloques ?? []).some((b) => b.ejercicios.length > 0);

  const diasParaVencer = periodoFin ? diasHasta(periodoFin, hoyISO) : null;
  const porVencer = diasParaVencer !== null && diasParaVencer >= 0 && diasParaVencer <= DIAS_AVISO_VENCIMIENTO;
  const cuentaVencida = diasParaVencer !== null && diasParaVencer < 0;

  return (
    <div className="flex flex-col gap-6">
      {porVencer && periodoFin && (
        <div className="flex items-center gap-3 rounded-lg bg-amber-500/10 p-4 text-sm text-amber-500">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>
            {diasParaVencer === 0
              ? "Tu período de entrenamiento vence hoy."
              : `Tu período de entrenamiento vence en ${diasParaVencer} día${diasParaVencer === 1 ? "" : "s"} (${fechaCorta(periodoFin)}).`}{" "}
            Hablá con el profe para renovarlo.
          </span>
        </div>
      )}

      {cuentaVencida ? (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Lock className="h-4 w-4" />
          </span>
          <p className="text-sm text-body">
            Tu período de entrenamiento terminó. Hablá con el profe para renovarlo.
            {periodoInicio && periodoFin && (
              <span className="block text-xs text-muted">
                Período habilitado: {fechaCorta(periodoInicio)} al {fechaCorta(periodoFin)}.
              </span>
            )}
          </p>
        </div>
      ) : (
        <>
          <section className="flex items-center justify-center gap-6 rounded-lg border border-surface-high bg-transparent p-5">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-blue-light" />
              <div>
                <p className="font-bold text-ink">{rachaActual} seguidos</p>
                <p className="text-xs text-muted">Racha actual</p>
              </div>
            </div>
            <span className="h-8 w-px bg-surface-high" />
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-blue-light" />
              <div>
                <p className="font-bold text-ink">{sesionesEsteMes}</p>
                <p className="text-xs text-muted">Este mes</p>
              </div>
            </div>
          </section>

          {semanas.length === 0 ? (
            <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
              Todavía no hay ningún plan cargado. Hablá con el profe.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {semanas.map((semana) => {
                const abierta = semanaAbierta === semana.numeroSemana;
                return (
                  <div key={semana.numeroSemana} className="flex flex-col gap-2 rounded-lg bg-surface p-3">
                    <button
                      type="button"
                      onClick={() => setSemanaAbierta(abierta ? null : semana.numeroSemana)}
                      aria-expanded={abierta}
                      className="flex items-center justify-between gap-2 px-1 py-1 text-left"
                    >
                      <span className="text-sm font-bold uppercase tracking-wide text-ink">
                        Semana {semana.numeroSemana}
                      </span>
                      <ChevronDown className={`h-4 w-4 text-muted transition-transform ${abierta ? "rotate-180" : ""}`} />
                    </button>

                    {abierta && (
                      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                        {semana.dias.map((dia) => {
                          const completado = Boolean(dia.sesion);
                          const seleccionado = dia.id === diaSeleccionadoId;
                          return (
                            <button
                              key={dia.id}
                              type="button"
                              onClick={() => setDiaSeleccionadoId(dia.id)}
                              aria-pressed={seleccionado}
                              className={`hover-select flex flex-col items-center gap-0.5 rounded-md p-2 text-center transition-colors ${
                                completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"
                              } ${seleccionado ? "ring-2 ring-inset ring-blue-light" : ""}`}
                            >
                              <span className="text-sm font-extrabold">Día {dia.numeroDia}</span>
                              {dia.nombre && <span className="truncate text-[0.65rem] opacity-80">{dia.nombre}</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {diaSeleccionado &&
            (!tienePlanContenido ? (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
                  <Dumbbell className="h-4 w-4" />
                </span>
                <p className="text-sm text-body">El profe todavía no cargó los ejercicios de este día.</p>
              </div>
            ) : diaSeleccionado.sesion ? (
              <PlanSoloLectura
                key={diaSeleccionado.id}
                plan={diaSeleccionado.bloques}
                sesion={diaSeleccionado.sesion}
              />
            ) : (
              <RegistrarEntrenamiento
                key={diaSeleccionado.id}
                diaId={diaSeleccionado.id}
                plan={diaSeleccionado.bloques}
                ultimosRegistros={ultimosRegistros}
              />
            ))}
        </>
      )}

      <Link
        href="/entrenamientos/historial"
        className="flex items-center justify-between gap-3 rounded-lg bg-surface p-4 text-sm text-body transition-colors hover:text-blue-light"
      >
        <span className="flex items-center gap-2">
          <History className="h-4 w-4" />
          Historial completo
        </span>
      </Link>
    </div>
  );
}
