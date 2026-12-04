"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { construirGrillaMes, MESES } from "@/lib/fecha";
import type { ResumenDia } from "@/lib/agenda-antropometria";
import { ANILLO } from "./piezas";

const INICIALES = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Mes de la agenda, lunes primero. Cada día con horarios muestra cuánto tiene
 * ocupado: anillo = todo libre, número sobre fondo = cuántos pacientes (el
 * relleno pasa a sólido cuando no queda nada libre). Sirve para elegir un día
 * (agenda) o varios (hoja "Cargar horarios", con `multiple`).
 */
export function CalendarioTurnos({
  anio,
  mes,
  hoy,
  resumen,
  seleccion,
  onTocarDia,
  onCambiarMes,
  onIrAHoy,
  deshabilitarPasados = false,
  cargando = false,
  multiple = false,
}: {
  anio: number;
  mes: number;
  hoy: string;
  resumen: Map<string, ResumenDia>;
  seleccion: Set<string>;
  onTocarDia: (fecha: string) => void;
  onCambiarMes: (delta: -1 | 1) => void;
  onIrAHoy?: () => void;
  deshabilitarPasados?: boolean;
  cargando?: boolean;
  multiple?: boolean;
}) {
  const celdas = construirGrillaMes(anio, mes);
  const esMesDeHoy = hoy.startsWith(`${anio}-${String(mes).padStart(2, "0")}`);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onCambiarMes(-1)}
          aria-label="Mes anterior"
          className={`flex h-10 w-10 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink ${ANILLO}`}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="flex flex-1 items-center justify-center gap-2 text-base font-extrabold uppercase tracking-wide text-ink">
          {MESES[mes - 1]} {anio}
          {cargando && <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Cargando" />}
        </p>
        <button
          type="button"
          onClick={() => onCambiarMes(1)}
          aria-label="Mes siguiente"
          className={`flex h-10 w-10 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink ${ANILLO}`}
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[0.6875rem] font-bold uppercase tracking-wide text-muted" aria-hidden="true">
        {INICIALES.map((inicial, i) => (
          <span key={i}>{inicial}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1" role={multiple ? "group" : undefined} aria-label={multiple ? "Días" : undefined}>
        {celdas.map(({ fecha, delMesActual }) => {
          if (!delMesActual) return <span key={fecha} aria-hidden="true" />;
          const dia = resumen.get(fecha);
          const pasado = fecha < hoy;
          const deshabilitado = deshabilitarPasados && pasado;
          const elegido = seleccion.has(fecha);
          const esHoy = fecha === hoy;
          const numero = Number(fecha.slice(8));

          return (
            <button
              key={fecha}
              type="button"
              disabled={deshabilitado}
              onClick={() => onTocarDia(fecha)}
              aria-pressed={elegido}
              aria-label={etiquetaDia(numero, dia, esHoy)}
              className={`relative flex h-12 flex-col sm:h-14 items-center justify-center gap-0.5 rounded-md text-sm font-bold tabular-nums transition-colors ${ANILLO} ${
                elegido
                  ? "bg-ink text-night"
                  : deshabilitado
                    ? "cursor-not-allowed text-muted/40"
                    : pasado
                      ? "text-muted hover:bg-surface-high"
                      : "text-ink hover:bg-surface-high"
              }`}
            >
              <span className={esHoy && !elegido ? "text-blue-light underline decoration-2 underline-offset-4" : ""}>{numero}</span>
              <MarcaDia dia={dia} elegido={elegido} />
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-blue-light" aria-hidden="true" />
            Todo libre
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-full bg-blue/35 px-1.5 text-[0.625rem] font-extrabold text-ink" aria-hidden="true">
              2
            </span>
            Pacientes
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded-full bg-blue px-1.5 text-[0.625rem] font-extrabold text-ink" aria-hidden="true">
              4
            </span>
            Completo
          </span>
        </div>
        {onIrAHoy && !esMesDeHoy && (
          <button type="button" onClick={onIrAHoy} className={`rounded-full px-2 py-1 font-bold text-blue-light hover:text-ink ${ANILLO}`}>
            Volver a hoy
          </button>
        )}
      </div>
    </div>
  );
}

function MarcaDia({ dia, elegido }: { dia: ResumenDia | undefined; elegido: boolean }) {
  if (!dia) return <span className="h-3.5" aria-hidden="true" />;
  if (dia.estado === "libre") {
    return <span className={`h-2.5 w-2.5 rounded-full border-2 ${elegido ? "border-night" : "border-blue-light"}`} aria-hidden="true" />;
  }
  return (
    <span
      aria-hidden="true"
      className={`min-w-4 rounded-full px-1 text-[0.625rem] font-extrabold leading-[0.875rem] ${
        elegido ? "bg-night text-ink" : dia.estado === "completo" ? "bg-blue text-ink" : "bg-blue/35 text-ink"
      }`}
    >
      {dia.reservados}
    </span>
  );
}

function etiquetaDia(numero: number, dia: ResumenDia | undefined, esHoy: boolean): string {
  const base = `${numero}${esHoy ? ", hoy" : ""}`;
  if (!dia) return base;
  if (dia.estado === "libre") return `${base}: ${dia.libres} horarios libres`;
  return `${base}: ${dia.reservados} con paciente, ${dia.libres} libres`;
}
