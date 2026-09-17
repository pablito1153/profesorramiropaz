"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { construirGrillaMes, MESES } from "@/lib/fecha";
import { DiaCalendario, INICIALES_DIAS } from "./DiaCalendario";

/**
 * Calendario mensual reutilizado tanto por la Agenda (vista "Mes") como por
 * el selector de destino de "Copiar comidas": grilla de 7 columnas hecha a
 * mano (sin librería, ver lib/fecha.ts), hoy resaltado, punto en los días
 * con comidas cargadas. Los días de meses lindantes (relleno de semana) se
 * muestran atenuados y no son clickeables — mantiene la navegación simple:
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
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-ink">
          {MESES[mes - 1]} {anio}
          {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin text-verde-light" />}
        </p>
        <button
          type="button"
          onClick={() => onCambiarMes(1)}
          aria-label="Mes siguiente"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[0.6875rem] font-bold uppercase tracking-wide text-muted">
        {INICIALES_DIAS.map((inicial, indice) => (
          // Índice como key: son 7 letras fijas que nunca se reordenan ni cambian, sin identidad propia más allá de la posición.
          <span key={indice}>{inicial}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {celdas.map((celda) => (
          <DiaCalendario
            key={celda.fecha}
            fecha={celda.fecha}
            esHoy={celda.fecha === hoy}
            seleccionado={celda.fecha === fechaSeleccionada}
            tieneComida={celda.delMesActual && diasConComida.has(celda.fecha)}
            atenuado={!celda.delMesActual}
            deshabilitado={celda.fecha === fechaDeshabilitada}
            onSeleccionar={onSeleccionar}
          />
        ))}
      </div>
    </div>
  );
}
