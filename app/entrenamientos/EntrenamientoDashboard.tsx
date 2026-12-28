"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ChevronLeft, ChevronRight, Dumbbell, Lock } from "lucide-react";
import type { EntrenamientoDia, EntrenamientoSemana, PlanAlumno, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { fechaCorta } from "@/lib/fecha";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { ProveedorMensajesDia } from "@/components/conversacion/MensajesDelDia";
import { Portada, PortadaTitulo } from "@/components/ritmo/Portada";
import { SobreProfe } from "@/components/ritmo/SobreProfe";
import { Franjas } from "@/components/ritmo/Franjas";
import { ContenidoDia, TIRA_DIAS, TarjetaRami, TituloDia, claseDia } from "@/components/ritmo/Sesion";
import { Festejo } from "@/components/ritmo/Festejo";
import { borrarBorradorSesion } from "@/lib/borrador-sesion";
import { acabaDeTerminar } from "@/lib/festejo";
import { diaQueToca, ordenDelDia } from "@/lib/dia-que-toca";
import { fraseDelDia } from "@/lib/frases-dia";
import { ejercicioDelDia } from "@/lib/personaje";
import { mensajePrevioVisible } from "@/lib/mensaje-previo";
import { PlanSoloLectura } from "./PlanSoloLectura";
import { RegistrarEntrenamiento } from "./RegistrarEntrenamiento";

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

const DIAS_AVISO_VENCIMIENTO = 7;

const FLECHA =
  "flex h-11 w-9 items-center justify-center rounded-md outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-ink disabled:opacity-35";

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
  diaInicialId = null,
  alTerminarDemo,
}: {
  /** Día con el que arranca seleccionado (viene de ?dia= en la URL). */
  diaInicialId?: string | null;
  /** Sólo en /demo: ahí terminar un día no manda nada al servidor. */
  alTerminarDemo?: (diaId: string) => void;
  alumnoId?: string | null;
  /** Ya no se usa acá (la conversación está en el sobre); queda porque la pasan la página y app/dev-reel. */
  nombreAlumno?: string;
  plan: PlanAlumno;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  periodoInicio: string | null;
  periodoFin: string | null;
  hoyISO: string;
}) {
  const { semanas, requierePeriodoInicio } = plan;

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
    const toca = diaQueToca(semanas);
    if (toca) return { diaId: toca.dia.id, numeroSemana: toca.semana.numeroSemana };
    const primeraSemana = semanas[0];
    if (!primeraSemana) return null;
    return { diaId: primerPendienteDeSemana(primeraSemana), numeroSemana: primeraSemana.numeroSemana };
  }, [semanas, diaInicialId]);

  const idQueToca = diaQueToca(semanas)?.dia.id ?? null;
  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(inicial?.diaId ?? null);
  const [numeroSemanaActual, setNumeroSemanaActual] = useState<number | null>(inicial?.numeroSemana ?? null);
  const [direccionDia, setDireccionDia] = useState(1);
  // Entrenando sólo queda a la vista el entrenamiento: ni portada, ni semana, ni navegación del celular.
  const [entrenando, setEntrenando] = useState(false);
  // El lugar del botón de empezar, adentro de la portada; el botón lo pone `RegistrarEntrenamiento`, que tiene el cronómetro.
  const [ranuraEmpezar, setRanuraEmpezar] = useState<HTMLElement | null>(null);
  const prefiereMenosMovimiento = useReducedMotion();

  // Al guardar, la página se actualiza y el plan llega con ese día ya hecho: ahí se festeja.
  const [festejado, setFestejado] = useState<string | null>(null);
  const [semanasVistas, setSemanasVistas] = useState(semanas);
  if (semanas !== semanasVistas) {
    setSemanasVistas(semanas);
    if (acabaDeTerminar(semanasVistas, semanas, diaSeleccionadoId)) {
      setFestejado(diaSeleccionadoId);
      setEntrenando(false);
    }
  }
  useEffect(() => {
    // Se guardó de verdad: el borrador de ese día ya cumplió su función.
    if (festejado) borrarBorradorSesion(festejado);
  }, [festejado]);
  const cerrarFestejo = useCallback(() => {
    setFestejado(null);
    window.scrollTo({ top: 0 });
  }, []);

  const indiceSemanaActual =
    numeroSemanaActual === null ? -1 : semanas.findIndex((s) => s.numeroSemana === numeroSemanaActual);
  const semanaActual = indiceSemanaActual >= 0 ? semanas[indiceSemanaActual] : null;

  function irASemana(indice: number) {
    const semana = semanas[indice];
    if (!semana) return;
    setDireccionDia(indice > indiceSemanaActual ? 1 : -1);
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
  const orden = diaSeleccionado ? ordenDelDia(semanas, diaSeleccionado.id) : 0;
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

  // La semana se elige en la portada; sin plan vigente no hay nada que elegir.
  const porEntrenar = tienePlanContenido && !diaSeleccionado?.sesion;
  const conPortadaDeDia = !cuentaVencida && !requierePeriodoInicio && semanaActual !== null && diaSeleccionado !== null;

  return (
    <div className="flex flex-col gap-6">
      {entrenando ? null : conPortadaDeDia ? (
        <>
          {/* Durante el festejo el personaje está allá: dos escenas 3D a la vez es mucho para un celular. */}
          <Portada personaje={festejado ? undefined : ejercicioDelDia(hoyISO, orden)} className="personaje-bajo lg:min-h-96">
            <div className="relative flex items-center justify-between gap-3">
              <div className="-ml-2 flex items-center">
                <button
                  type="button"
                  onClick={() => irASemana(indiceSemanaActual - 1)}
                  disabled={indiceSemanaActual <= 0}
                  aria-label="Semana anterior"
                  className={FLECHA}
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <p className="min-w-24 text-center text-base font-bold" aria-live="polite">
                  Semana {semanaActual.numeroSemana}
                </p>
                <button
                  type="button"
                  onClick={() => irASemana(indiceSemanaActual + 1)}
                  disabled={indiceSemanaActual >= semanas.length - 1}
                  aria-label="Semana siguiente"
                  className={FLECHA}
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </div>
              <SobreProfe />
            </div>
            <div className="pointer-events-none relative mt-[var(--alto-personaje)] *:pointer-events-auto lg:mt-10">
              <TituloDia dia={diaSeleccionado} numeroSemana={semanaActual.numeroSemana} frase={fraseDelDia(hoyISO, orden)}>
                <div className="mt-2 flex max-w-sm flex-col gap-2">
                  <p className="text-sm text-ink/90">
                    {finalizados} de {diasDelPeriodo.length} entrenamientos del período
                  </p>
                  <Franjas total={diasDelPeriodo.length} hechas={finalizados} />
                </div>
                {porEntrenar && <div ref={setRanuraEmpezar} className="mt-3 flex min-h-16" />}
              </TituloDia>
            </div>
          </Portada>

          <div className={TIRA_DIAS}>
            {semanaActual.dias.map((dia) => (
              <button
                key={dia.id}
                type="button"
                onClick={() => elegirDia(dia)}
                aria-pressed={dia.id === diaSeleccionadoId}
                className={claseDia(dia.id === diaSeleccionadoId)}
              >
                <ContenidoDia dia={dia} elegido={dia.id === diaSeleccionadoId} teToca={dia.id === idQueToca} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <PortadaTitulo titulo="Entrenar" toma="movilidad" />
      )}

      {!entrenando && porVencer && periodoFin && (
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
          ) : null}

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
                {/* Los mensajes del día (renglón "Rami: …" de cada ejercicio). La conversación completa está en el sobre. */}
                <ProveedorMensajesDia
                  diaId={diaSeleccionado.id}
                  alumnoId={alumnoId}
                  lado="alumno"
                  nombresAncla={nombresAncla}
                >
                {/* Mientras el día no esté completado; texto plano (React lo escapa), con los saltos de línea del profe. */}
                {(() => {
                  const mensaje = mensajePrevioVisible(diaSeleccionado.mensajePrevio, Boolean(diaSeleccionado.sesion));
                  return mensaje && !entrenando ? (
                    <section aria-label="Antes de empezar" className="mb-6">
                      <TarjetaRami titulo="Antes de empezar">{mensaje}</TarjetaRami>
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
                    titulo={`Día ${diaSeleccionado.numeroDia}`}
                    entrenando={entrenando}
                    onEntrenar={setEntrenando}
                    ranuraEmpezar={ranuraEmpezar}
                    alTerminarDemo={alTerminarDemo && (() => alTerminarDemo(diaSeleccionado.id))}
                  />
                )}
                </ProveedorMensajesDia>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      <AnimatePresence>
        {festejado && diaSeleccionado?.id === festejado && (
          <Festejo key={festejado} dia={diaSeleccionado} semanas={semanas} onCerrar={cerrarFestejo} />
        )}
      </AnimatePresence>
    </div>
  );
}
