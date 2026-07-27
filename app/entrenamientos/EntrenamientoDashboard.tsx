"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Dumbbell, Flame, History, Lock } from "lucide-react";
import type { EntrenamientoDia, EntrenamientoSemana, PlanAlumno, UltimoRegistroEjercicio } from "@/lib/rutinas";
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
  const { semanas, rachaActual, sesionesEsteMes, requierePeriodoInicio } = plan;

  function primerPendienteDeSemana(semana: EntrenamientoSemana): string | null {
    return (semana.dias.find((d) => !d.sesion) ?? semana.dias[0])?.id ?? null;
  }

  // Busca el primer día pendiente (sin sesión) recorriendo las semanas en
  // orden, y la semana a la que pertenece, para que el navegador arranque
  // mostrando justo esa semana: si arrancáramos siempre en semanas[0] pero
  // el primer pendiente vive en la semana 2+ (ej. semana 1 ya completa),
  // quedaría un día seleccionado que no es el que se está mostrando.
  const inicial = useMemo(() => {
    for (const semana of semanas) {
      const dia = semana.dias.find((d) => !d.sesion);
      if (dia) return { diaId: dia.id, numeroSemana: semana.numeroSemana };
    }
    const primeraSemana = semanas[0];
    if (!primeraSemana) return null;
    return { diaId: primerPendienteDeSemana(primeraSemana), numeroSemana: primeraSemana.numeroSemana };
  }, [semanas]);

  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(inicial?.diaId ?? null);
  const [numeroSemanaActual, setNumeroSemanaActual] = useState<number | null>(inicial?.numeroSemana ?? null);

  const indiceSemanaActual =
    numeroSemanaActual === null ? -1 : semanas.findIndex((s) => s.numeroSemana === numeroSemanaActual);
  const semanaActual = indiceSemanaActual >= 0 ? semanas[indiceSemanaActual] : null;

  function irASemana(indice: number) {
    const semana = semanas[indice];
    if (!semana) return;
    setNumeroSemanaActual(semana.numeroSemana);
    setDiaSeleccionadoId(primerPendienteDeSemana(semana));
  }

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
      ) : requierePeriodoInicio ? (
        <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Lock className="h-4 w-4" />
          </span>
          <p className="text-sm text-body">Tu profe todavía no definió la fecha de inicio de tu ciclo.</p>
        </div>
      ) : (
        <>
          {semanas.length === 0 ? (
            <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
              Todavía no hay ningún plan cargado. Hablá con el profe.
            </div>
          ) : (
            semanaActual && (
              <section className="flex flex-col gap-3 rounded-lg border border-surface-high bg-transparent p-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => irASemana(indiceSemanaActual - 1)}
                    disabled={indiceSemanaActual <= 0}
                    aria-label="Semana anterior"
                    className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-high hover:text-blue-light disabled:pointer-events-none disabled:opacity-30"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <span className="text-sm font-bold uppercase tracking-wide text-ink">
                    Semana {semanaActual.numeroSemana}
                  </span>
                  <button
                    type="button"
                    onClick={() => irASemana(indiceSemanaActual + 1)}
                    disabled={indiceSemanaActual >= semanas.length - 1}
                    aria-label="Semana siguiente"
                    className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-high hover:text-blue-light disabled:pointer-events-none disabled:opacity-30"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex gap-1.5">
                  {semanaActual.dias.map((dia) => {
                    const completado = Boolean(dia.sesion);
                    const bloqueadoPorFecha = dia.vencido || semanaActual.estado === "futura";
                    const seleccionado = dia.id === diaSeleccionadoId;
                    return (
                      <button
                        key={dia.id}
                        type="button"
                        onClick={() => setDiaSeleccionadoId(dia.id)}
                        aria-pressed={seleccionado}
                        className={`hover-select flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md py-4 text-center transition-colors ${
                          completado
                            ? "bg-emerald-500 text-ink"
                            : bloqueadoPorFecha
                              ? "bg-surface-high text-muted opacity-50"
                              : "bg-surface-high text-body"
                        } ${seleccionado ? "ring-2 ring-inset ring-blue-light" : ""}`}
                      >
                        {bloqueadoPorFecha && <Lock className="h-3 w-3" />}
                        <span className="text-sm font-extrabold">Día {dia.numeroDia}</span>
                        {dia.nombre && <span className="truncate text-[0.65rem] opacity-80">{dia.nombre}</span>}
                      </button>
                    );
                  })}
                </div>
              </section>
            )
          )}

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

          {diaSeleccionado &&
            (diaSeleccionado.vencido ? (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-muted">
                  <Lock className="h-4 w-4" />
                </span>
                <p className="text-sm text-body">No se llegó a completar. Esta semana ya venció.</p>
              </div>
            ) : semanaActual?.estado === "futura" ? (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-muted">
                  <Lock className="h-4 w-4" />
                </span>
                <p className="text-sm text-body">Todavía no llegó esta semana.</p>
              </div>
            ) : !tienePlanContenido ? (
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
