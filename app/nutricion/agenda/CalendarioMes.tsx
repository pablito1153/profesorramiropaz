"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { construirGrillaMes, MESES } from "@/lib/fecha";

const INICIALES_DIAS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Calendario mensual reutilizado tanto por la Agenda (pantalla principal)
 * como por el selector de destino de "Copiar comidas": grilla de 7 columnas
 * hecha a mano (sin librería, ver lib/fecha.ts), hoy resaltado, punto en los
 * días con comidas cargadas. Los días de meses lindantes (relleno de semana)
 * se muestran atenuados y no son clickeables — mantiene la navegación simple:
 * para ver ese día hay que cambiar de mes con las flechas.
 */
export function CalendarioMes({
  anio,
  mes,
  hoy,
  fechaSeleccionada,
  diasConComida,
  onSeleccionar,
  onCambiarMes,
  cargando = false,
  fechaDeshabilitada,
}: {
  anio: number;
  mes: number;
  hoy: string;
  fechaSeleccionada: string | null;
  diasConComida: Set<string>;
  onSeleccionar: (fecha: string) => void;
  onCambiarMes: (delta: -1 | 1) => void;
  cargando?: boolean;
  /** Ej: el propio día de origen al elegir destino para "Copiar comidas". */
  fechaDeshabilitada?: string;
}) {
  const celdas = construirGrillaMes(anio, mes);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onCambiarMes(-1)}
          aria-label="Mes anterior"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-ink">
          {MESES[mes - 1]} {anio}
          {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-light" />}
        </p>
        <button
          type="button"
          onClick={() => onCambiarMes(1)}
          aria-label="Mes siguiente"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[0.65rem] font-bold uppercase tracking-wide text-muted">
        {INICIALES_DIAS.map((inicial, indice) => (
          // Índice como key: son 7 letras fijas que nunca se reordenan ni cambian, sin identidad propia más allá de la posición.
          <span key={indice}>{inicial}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {celdas.map((celda) => {
          const diaNumero = Number(celda.fecha.slice(-2));
          const esHoy = celda.fecha === hoy;
          const seleccionado = celda.fecha === fechaSeleccionada;
          const tieneComida = diasConComida.has(celda.fecha);
          const deshabilitado = !celda.delMesActual || celda.fecha === fechaDeshabilitada;

          return (
            <button
              key={celda.fecha}
              type="button"
              disabled={deshabilitado}
              onClick={() => onSeleccionar(celda.fecha)}
              aria-current={esHoy ? "date" : undefined}
              aria-pressed={seleccionado}
              className={`relative flex aspect-square flex-col items-center justify-center gap-0.5 rounded-md text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light ${
                !celda.delMesActual
                  ? "text-muted/30"
                  : seleccionado
                    ? "glow-blue bg-blue text-ink"
                    : esHoy
                      ? "text-blue-light ring-1 ring-inset ring-blue-light"
                      : celda.fecha === fechaDeshabilitada
                        ? "text-muted/40"
                        : "text-body hover:bg-surface-high hover:text-ink"
              }`}
            >
              {diaNumero}
              {tieneComida && celda.delMesActual && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${seleccionado ? "bg-ink" : "bg-blue-light"}`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
