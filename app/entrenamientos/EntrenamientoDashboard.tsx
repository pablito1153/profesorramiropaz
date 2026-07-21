"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Dumbbell,
  Flame,
  History,
  Lock,
  Moon,
  Target,
  Trophy,
} from "lucide-react";
import type {
  BloquePlanificado,
  DiaEntrenamiento,
  ResumenEntrenamiento,
  SesionRegistrada,
} from "@/lib/rutinas";
import { vibrar } from "@/lib/haptics";
import { obtenerSemanaAction } from "./actions";
import { PlanSoloLectura } from "./PlanSoloLectura";
import { RegistrarEntrenamiento } from "./RegistrarEntrenamiento";

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function sumarDias(fecha: string, dias: number): string {
  const d = parsearFecha(fecha);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fechaCorta(fecha: string): string {
  return parsearFecha(fecha).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

const DIAS_AVISO_VENCIMIENTO = 7;

/** Días hasta que venza el período (puede dar 0 o negativo si ya venció). */
function diasHasta(fecha: string, hoyISO: string): number {
  const MS_POR_DIA = 1000 * 60 * 60 * 24;
  return Math.round((parsearFecha(fecha).getTime() - parsearFecha(hoyISO).getTime()) / MS_POR_DIA);
}

/** "hoy" / "ayer" / "hace N días|semanas|meses" para una fecha pasada. */
function haceTiempo(fecha: string, hoyISO: string): string {
  const dias = Math.max(0, diasHasta(hoyISO, fecha));
  if (dias === 0) return "hoy";
  if (dias === 1) return "ayer";
  if (dias < 7) return `hace ${dias} días`;
  if (dias < 30) {
    const semanas = Math.round(dias / 7);
    return `hace ${semanas} semana${semanas === 1 ? "" : "s"}`;
  }
  const meses = Math.round(dias / 30);
  return `hace ${meses} mes${meses === 1 ? "" : "es"}`;
}

export function EntrenamientoDashboard({
  resumen,
  planPorFecha,
  sesionesPorFecha,
  periodoInicio,
  periodoFin,
}: {
  resumen: ResumenEntrenamiento;
  planPorFecha: Record<string, BloquePlanificado[]>;
  sesionesPorFecha: Record<string, SesionRegistrada>;
  periodoInicio: string | null;
  periodoFin: string | null;
}) {
  const { hoyISO, record, sesionesEstaSemana, sesionesEsteMes, rachaActual, desafios } = resumen;

  const [semana, setSemana] = useState<DiaEntrenamiento[]>(resumen.semana);
  const [planDia, setPlanDia] = useState(planPorFecha);
  const [sesionesDia, setSesionesDia] = useState(sesionesPorFecha);
  const [cargandoSemana, setCargandoSemana] = useState(false);

  const hoy = resumen.semana.find((d) => d.fecha === hoyISO);
  const [seleccionada, setSeleccionada] = useState(hoy?.fecha ?? resumen.semana[0].fecha);

  // `semana`/`planDia`/`sesionesDia` arrancan del resumen inicial pero después
  // viven solas (irASemana las reemplaza al navegar a otra semana), así que
  // un `resumen` nuevo por revalidación (ej. después de terminar el
  // entrenamiento de hoy) no las toca solo. Si seguimos mirando la misma
  // semana que describe `resumen` (no navegamos), las resincronizamos acá
  // para que el día recién terminado se pinte sin recargar la página.
  const [resumenAnterior, setResumenAnterior] = useState(resumen);
  if (resumen !== resumenAnterior) {
    const mismaSemana = semana[0]?.fecha === resumenAnterior.semana[0]?.fecha;
    setResumenAnterior(resumen);
    if (mismaSemana) {
      setSemana(resumen.semana);
      setPlanDia(planPorFecha);
      setSesionesDia(sesionesPorFecha);
    }
  }

  const diaSeleccionado = semana.find((d) => d.fecha === seleccionada) ?? semana[0];
  const planDelDia = planDia[diaSeleccionado.fecha] ?? [];
  const tienePlanContenido = planDelDia.some((b) => b.ejercicios.length > 0);
  const esFuturo = diaSeleccionado.fecha > hoyISO;
  const bloqueado = diaSeleccionado.estado === "bloqueado";

  const diasParaVencer = periodoFin ? diasHasta(periodoFin, hoyISO) : null;
  const porVencer = diasParaVencer !== null && diasParaVencer >= 0 && diasParaVencer <= DIAS_AVISO_VENCIMIENTO;

  // Detecta desafíos que acaban de pasar a completado y la racha que acaba
  // de subir (comparado contra el resumen anterior) para darles un pulso de
  // celebración en vez de que el número cambie en silencio.
  const desafiosKey = desafios.map((d) => `${d.id}:${d.completado}`).join(",");
  const desafiosPrevios = useRef(new Map(desafios.map((d) => [d.id, d.completado])));
  const rachaPrevia = useRef(rachaActual);
  const [celebrando, setCelebrando] = useState<Set<string>>(new Set());
  const [rachaCelebrando, setRachaCelebrando] = useState(false);

  useEffect(() => {
    const nuevos = desafios.filter((d) => d.completado && desafiosPrevios.current.get(d.id) === false);
    desafiosPrevios.current = new Map(desafios.map((d) => [d.id, d.completado]));
    if (nuevos.length === 0) return;
    setCelebrando(new Set(nuevos.map((d) => d.id)));
    vibrar([10, 40, 10]);
    const t = setTimeout(() => setCelebrando(new Set()), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desafiosKey]);

  useEffect(() => {
    const subio = rachaActual > rachaPrevia.current;
    rachaPrevia.current = rachaActual;
    if (!subio) return;
    setRachaCelebrando(true);
    const t = setTimeout(() => setRachaCelebrando(false), 1200);
    return () => clearTimeout(t);
  }, [rachaActual]);

  const rangoLabel = useMemo(() => {
    if (semana.some((d) => d.fecha === hoyISO)) return "Esta semana";
    const primero = parsearFecha(semana[0].fecha);
    const ultimo = parsearFecha(semana[6].fecha);
    const mesUltimo = ultimo.toLocaleDateString("es-AR", { month: "short" });
    return primero.getMonth() === ultimo.getMonth()
      ? `${primero.getDate()}–${ultimo.getDate()} ${mesUltimo}`
      : `${primero.getDate()} ${primero.toLocaleDateString("es-AR", { month: "short" })} – ${ultimo.getDate()} ${mesUltimo}`;
  }, [semana, hoyISO]);

  async function irASemana(fechaReferencia: string) {
    setCargandoSemana(true);
    const datos = await obtenerSemanaAction(fechaReferencia);
    if (datos) {
      setSemana(datos.semana);
      setPlanDia(datos.planPorFecha);
      setSesionesDia(datos.sesionesPorFecha);
      const hoyEnNueva = datos.semana.find((d) => d.fecha === hoyISO);
      setSeleccionada(hoyEnNueva?.fecha ?? datos.semana[0].fecha);
    }
    setCargandoSemana(false);
  }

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

      <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => irASemana(sumarDias(semana[0].fecha, -7))}
            disabled={cargandoSemana}
            aria-label="Semana anterior"
            className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-high hover:text-blue-light disabled:opacity-50"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h2 className="text-lg font-bold text-ink">{rangoLabel}</h2>
          <button
            type="button"
            onClick={() => irASemana(sumarDias(semana[0].fecha, 7))}
            disabled={cargandoSemana}
            aria-label="Semana siguiente"
            className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-high hover:text-blue-light disabled:opacity-50"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {cargandoSemana ? (
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="h-[68px] animate-pulse rounded-md bg-surface-high sm:h-[76px]" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1.5">
            {semana.map((dia) => {
              const esSeleccionada = dia.fecha === seleccionada;
              const base = "hover-select flex flex-col items-center gap-1 rounded-md p-2 text-center transition-colors sm:p-3";
              // Verde/rojo acá para que coincida con el calendario de actividad
              // de /historial (mismo lenguaje visual: entrenaste vs. no
              // completaste), aunque el resto de la app use el rojo de marca
              // como acento "positivo".
              const porEstado =
                dia.estado === "completado"
                  ? "bg-emerald-500 text-ink"
                  : dia.estado === "incompleto"
                    ? "bg-danger text-night"
                    : dia.estado === "hoy"
                      ? "border border-blue-light bg-surface-high text-ink"
                      : dia.estado === "pendiente"
                        ? "bg-surface-high text-body"
                        : "text-muted opacity-60";
              // ring-inset (no outline): un outline con offset se corta contra los
              // bordes del contenedor con overflow-x-auto (clipea también en Y).
              const anillo = esSeleccionada ? "ring-2 ring-inset ring-blue-light" : "";

              return (
                <button
                  key={dia.fecha}
                  onClick={() => setSeleccionada(dia.fecha)}
                  className={`${base} ${porEstado} ${anillo}`}
                >
                  <span className="text-[0.65rem] font-bold uppercase tracking-wide opacity-80">
                    {dia.diaSemana}
                  </span>
                  <span className="text-lg font-extrabold">{dia.numero}</span>
                  {dia.estado === "pendiente" && <span className="h-1.5 w-1.5 rounded-full bg-blue-light" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-4 text-sm text-body">
          <span className="flex items-center gap-1.5">
            <CalendarCheck className="h-4 w-4 text-blue-light" />
            {sesionesEstaSemana} esta semana
          </span>
          <span className="h-1 w-1 rounded-full bg-surface-high" />
          <span className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-blue-light" />
            {sesionesEsteMes} este mes
          </span>
        </div>

        {bloqueado ? (
          <div className="flex items-center gap-3 rounded-md bg-surface-high p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-blue-light">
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
        ) : diaSeleccionado.estado === "sin-sesion" ? (
          <div className="flex items-center gap-3 rounded-md bg-surface-high p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-blue-light">
              <Moon className="h-4 w-4" />
            </span>
            <p className="text-sm text-body">Descanso. No hay sesión programada este día.</p>
          </div>
        ) : !tienePlanContenido ? (
          <div className="flex items-center gap-3 rounded-md bg-surface-high p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-blue-light">
              {esFuturo ? <CalendarClock className="h-4 w-4" /> : <Dumbbell className="h-4 w-4" />}
            </span>
            <p className="text-sm text-body">
              {esFuturo
                ? "Todavía no hay plan cargado para este día."
                : "El profe todavía no cargó los ejercicios de este día."}
            </p>
          </div>
        ) : diaSeleccionado.fecha === hoyISO ? (
          <RegistrarEntrenamiento
            key={diaSeleccionado.fecha}
            fecha={diaSeleccionado.fecha}
            plan={planDelDia}
            sesion={sesionesDia[diaSeleccionado.fecha]}
          />
        ) : (
          <PlanSoloLectura
            key={diaSeleccionado.fecha}
            plan={planDelDia}
            sesion={sesionesDia[diaSeleccionado.fecha]}
            esFuturo={esFuturo}
          />
        )}
      </section>

      {record && (
        <section className="flex items-center justify-between gap-4 rounded-lg bg-surface p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Récord personal</p>
            <p className="mt-1 font-display text-4xl uppercase leading-none text-ink">
              {record.peso}
              <span className="ml-1 font-sans text-lg font-bold normal-case text-muted">kg</span>
            </p>
            <p className="mt-1 text-sm text-body">{record.ejercicio}, serie más pesada</p>
            {record.fecha && (
              <p className="text-xs text-muted">{haceTiempo(record.fecha, hoyISO)}</p>
            )}
          </div>
          <span className="glow-blue flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue text-ink">
            <Trophy className="h-5 w-5" />
          </span>
        </section>
      )}

      <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
        <div className="flex items-center gap-4">
          <motion.span
            animate={rachaCelebrando ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-blue-light ${
              rachaCelebrando ? "glow-blue bg-blue text-ink" : "bg-surface-high"
            }`}
          >
            <Flame className="h-5 w-5" />
          </motion.span>
          <div>
            <motion.p
              animate={rachaCelebrando ? { scale: [1, 1.08, 1] } : { scale: 1 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="font-bold text-ink"
            >
              {rachaActual} entrenamientos seguidos
            </motion.p>
            <p className="text-sm text-muted">Tu racha actual, no la cortes.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {desafios.map((d) => (
            <motion.span
              key={d.id}
              animate={celebrando.has(d.id) ? { scale: [1, 1.2, 1] } : { scale: 1 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${
                d.completado ? "bg-blue text-ink" : "border border-surface-high text-muted"
              } ${celebrando.has(d.id) ? "glow-blue" : ""}`}
            >
              {d.completado ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Circle className="h-3.5 w-3.5" />
              )}
              {d.texto}
            </motion.span>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Target className="h-4 w-4 text-blue-light" />
          RIR: Reps en reserva
        </h2>
        <ul className="flex flex-col gap-1.5 text-sm text-body">
          <li>
            <span className="font-bold text-ink">RIR 0:</span> no podés hacer ni una más
          </li>
          <li>
            <span className="font-bold text-ink">RIR 1:</span> podrías hacer 1 más
          </li>
          <li>
            <span className="font-bold text-ink">RIR 2–3:</span> zona óptima para fuerza
          </li>
          <li>
            <span className="font-bold text-ink">RIR 4+:</span> calentamiento / técnica
          </li>
        </ul>
      </section>

      <Link
        href="/entrenamientos/historial"
        className="flex items-center justify-between gap-3 rounded-lg bg-surface p-4 text-sm text-body transition-colors hover:text-blue-light"
      >
        <span className="flex items-center gap-2">
          <History className="h-4 w-4" />
          Historial completo
        </span>
        <ChevronRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
