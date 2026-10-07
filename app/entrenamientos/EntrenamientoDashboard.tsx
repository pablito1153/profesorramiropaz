"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ChevronLeft, ChevronRight, Dumbbell, Lock } from "lucide-react";
import type { EntrenamientoDia, EntrenamientoSemana, PlanAlumno, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { ConversacionDelDia } from "@/components/conversacion/ConversacionDelDia";
import { ProveedorMensajesDia } from "@/components/conversacion/MensajesDelDia";
import { useConversacionesAlumno } from "@/components/conversacion/ProveedorConversacionesAlumno";
import { mensajePrevioVisible } from "@/lib/mensaje-previo";
import { PlanSoloLectura } from "./PlanSoloLectura";
import { RegistrarEntrenamiento } from "./RegistrarEntrenamiento";

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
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
  alumnoId = null,
  nombreAlumno = "",
  diaInicialId = null,
}: {
  /** Día con el que arranca seleccionado (viene de ?dia= en la URL). */
  diaInicialId?: string | null;
  alumnoId?: string | null;
  nombreAlumno?: string;
  plan: PlanAlumno;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  periodoInicio: string | null;
  periodoFin: string | null;
  hoyISO: string;
}) {
  const { semanas, requierePeriodoInicio } = plan;
  // Días donde el profe contestó y el alumno todavía no lo vio: llevan un puntito.
  const { diasSinLeer } = useConversacionesAlumno();

  // El avance del período: los días del plan vigente (los mismos botones de arriba) y cuántos ya tienen sesión.
  const diasDelPeriodo = semanas.flatMap((s) => s.dias);
  const finalizados = diasDelPeriodo.filter((d) => d.sesion).length;

  function primerPendienteDeSemana(semana: EntrenamientoSemana): string | null {
    return (semana.dias.find((d) => !d.sesion) ?? semana.dias[0])?.id ?? null;
  }

  // Busca el primer día pendiente (sin sesión) recorriendo las semanas en
  // orden, y la semana a la que pertenece, para que el navegador arranque
  // mostrando justo esa semana: si arrancáramos siempre en semanas[0] pero
  // el primer pendiente vive en la semana 2+ (ej. semana 1 ya completa),
  // quedaría un día seleccionado que no es el que se está mostrando.
  const inicial = useMemo(() => {
    // Un día pedido desde afuera (la tarjeta del Inicio) gana, si está en el plan vigente.
    if (diaInicialId) {
      for (const semana of semanas) {
        if (semana.dias.some((d) => d.id === diaInicialId)) return { diaId: diaInicialId, numeroSemana: semana.numeroSemana };
      }
    }
    for (const semana of semanas) {
      const dia = semana.dias.find((d) => !d.sesion);
      if (dia) return { diaId: dia.id, numeroSemana: semana.numeroSemana };
    }
    const primeraSemana = semanas[0];
    if (!primeraSemana) return null;
    return { diaId: primerPendienteDeSemana(primeraSemana), numeroSemana: primeraSemana.numeroSemana };
  }, [semanas, diaInicialId]);

  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(inicial?.diaId ?? null);
  const [numeroSemanaActual, setNumeroSemanaActual] = useState<number | null>(inicial?.numeroSemana ?? null);
  const [direccionSemana, setDireccionSemana] = useState(1);
  const [direccionDia, setDireccionDia] = useState(1);
  const prefiereMenosMovimiento = useReducedMotion();

  const indiceSemanaActual =
    numeroSemanaActual === null ? -1 : semanas.findIndex((s) => s.numeroSemana === numeroSemanaActual);
  const semanaActual = indiceSemanaActual >= 0 ? semanas[indiceSemanaActual] : null;

  function irASemana(indice: number) {
    const semana = semanas[indice];
    if (!semana) return;
    const direccion = indice > indiceSemanaActual ? 1 : -1;
    setDireccionSemana(direccion);
    setDireccionDia(direccion);
    setNumeroSemanaActual(semana.numeroSemana);
    setDiaSeleccionadoId(primerPendienteDeSemana(semana));
  }

  function elegirDia(dia: EntrenamientoDia) {
    if (!semanaActual || dia.id === diaSeleccionadoId) return;
    const indiceAnterior = semanaActual.dias.findIndex((actual) => actual.id === diaSeleccionadoId);
    const indiceNuevo = semanaActual.dias.findIndex((actual) => actual.id === dia.id);
    setDireccionDia(indiceAnterior < 0 || indiceNuevo > indiceAnterior ? 1 : -1);
    setDiaSeleccionadoId(dia.id);
  }

  const diaSeleccionado: EntrenamientoDia | null =
    semanas.flatMap((s) => s.dias).find((d) => d.id === diaSeleccionadoId) ?? null;
  // Nombres de cada ejercicio y bloque del día, para rotular los mensajes anclados.
  const nombresAncla: Record<string, string> = {};
  for (const bloque of diaSeleccionado?.bloques ?? []) {
    nombresAncla[bloque.id] = bloque.nombre;
    for (const ej of bloque.ejercicios) nombresAncla[ej.id] = ej.nombre;
  }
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
            <AnimatePresence mode="wait" initial={false}>
              {semanaActual && (
              <motion.section
                key={semanaActual.numeroSemana}
                initial={{
                  opacity: 0,
                  transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionSemana * 18}px, 0, 0)`,
                }}
                animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
                exit={{
                  opacity: 0,
                  transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionSemana * -18}px, 0, 0)`,
                }}
                transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
                // Brillo rojo de marca desde la esquina, el mismo recurso que las tarjetas de Nutrición.
                className="flex flex-col gap-3 rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_0%_0%,rgb(201_23_37_/_22%),transparent_55%)] p-4"
              >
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
                  <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink">
                    Semana {semanaActual.numeroSemana}
                    {/* Ninguna semana bloquea ya, así que el único dato que
                        importa es en cuál estás parado hoy. */}
                    {semanaActual.estado === "activa" && (
                      <span className="rounded-full bg-blue-light/15 px-2 py-0.5 text-[0.65rem] tracking-normal text-blue-light">
                        En curso
                      </span>
                    )}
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
                    const seleccionado = dia.id === diaSeleccionadoId;
                    // El primer día pendiente del plan: el que le toca hacer ahora.
                    const teToca = dia.id === inicial?.diaId && !completado;
                    return (
                      <button
                        key={dia.id}
                        type="button"
                        onClick={() => elegirDia(dia)}
                        aria-pressed={seleccionado}
                        aria-label={`Día ${dia.numeroDia}${dia.nombre ? `, ${dia.nombre}` : ""}${completado ? ", completado" : teToca ? ", te toca" : ""}`}
                        className={`hover-select relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md py-4 text-center transition-colors ${
                          completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"
                        } ${seleccionado ? "dia-seleccionado" : ""}`}
                      >
                        {teToca && (
                          <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-blue px-2 py-0.5 text-[0.6rem] font-extrabold uppercase tracking-wide text-ink shadow-[0_4px_12px_-4px_rgb(201_23_37_/_70%)]">
                            Te toca
                          </span>
                        )}
                        {diasSinLeer.has(dia.id) && (
                          <span
                            role="img"
                            aria-label="Respuesta nueva del profe"
                            className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-blue-light ring-2 ring-surface"
                          />
                        )}
                        <span className="text-sm font-extrabold">Día {dia.numeroDia}</span>
                        {dia.nombre && <span className="truncate text-[0.65rem] opacity-80">{dia.nombre}</span>}
                      </button>
                    );
                  })}
                </div>
              </motion.section>
              )}
            </AnimatePresence>
          )}

          {/* Brillo centrado arriba y el número en Bebas grande, como las cifras de los carruseles. */}
          {diasDelPeriodo.length > 0 && (
            <section className="rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_50%_0%,rgb(201_23_37_/_24%),transparent_60%)] p-5 text-center">
              <p className="font-display text-5xl leading-none tracking-tight text-blue-light">
                {finalizados}
                <span className="text-muted">/{diasDelPeriodo.length}</span>
              </p>
              <p className="mt-1.5 text-sm text-muted">Entrenamientos finalizados en este período</p>
            </section>
          )}

          {/* Ni la semana pasada ni la futura bloquean: cualquier día del período
              se puede completar cuando el alumno pueda. Lo único que sigue
              cerrado es el período vencido (arriba) y un día ya completado. */}
          <AnimatePresence mode="wait" initial={false}>
            {diaSeleccionado && (
              <motion.div
                key={diaSeleccionado.id}
                initial={{
                  opacity: 0,
                  transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionDia * 14}px, 0, 0)`,
                }}
                animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
                exit={{
                  opacity: 0,
                  transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionDia * -10}px, 0, 0)`,
                }}
                transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
              >
                {/* Los mensajes del día se cargan una vez y los comparten el renglón "Rami: …" de cada ejercicio y el hilo de abajo. */}
                <ProveedorMensajesDia
                  diaId={diaSeleccionado.id}
                  alumnoId={alumnoId}
                  lado="alumno"
                  nombresAncla={nombresAncla}
                >
                {/* Mientras el día no esté completado; texto plano (React lo escapa), con los saltos de línea del profe. */}
                {(() => {
                  const mensaje = mensajePrevioVisible(diaSeleccionado.mensajePrevio, Boolean(diaSeleccionado.sesion));
                  return mensaje ? (
                    <section aria-label="Antes de empezar" className="mb-4 rounded-lg border border-blue-light/40 bg-blue-light/5 p-4">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-blue-light">Antes de empezar</h3>
                      <p className="mt-1.5 whitespace-pre-line break-words text-sm text-body">{mensaje}</p>
                    </section>
                  ) : null;
                })()}
                {!tienePlanContenido ? (
                  <div className="flex items-center gap-3 rounded-lg bg-surface p-5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
                      <Dumbbell className="h-4 w-4" />
                    </span>
                    <p className="text-sm text-body">El profe todavía no cargó los ejercicios de este día.</p>
                  </div>
                ) : diaSeleccionado.sesion ? (
                  <PlanSoloLectura plan={diaSeleccionado.bloques} sesion={diaSeleccionado.sesion} />
                ) : (
                  <RegistrarEntrenamiento
                    diaId={diaSeleccionado.id}
                    plan={diaSeleccionado.bloques}
                    ultimosRegistros={ultimosRegistros}
                    ultimosBloques={plan.ultimosBloques}
                  />
                )}
                {/* Fuera del formulario del día: escribirle al profe no es parte de terminar el entrenamiento. */}
                {alumnoId && (
                  <div className="mt-4">
                    <ConversacionDelDia
                      diaId={diaSeleccionado.id}
                      alumnoId={alumnoId}
                      lado="alumno"
                      nombreAlumno={nombreAlumno}
                      comentarioInicial={diaSeleccionado.sesion?.comentario ?? null}
                    />
                  </div>
                )}
                </ProveedorMensajesDia>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
