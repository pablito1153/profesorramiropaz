"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { diasDeLaSemana, fechaCorta } from "@/lib/fecha";
import { DiaCalendario, INICIALES_DIAS } from "./DiaCalendario";

/**
 * Semana actual como fila única de 7 días — vista por defecto de la Agenda:
 * para organizar comidas del día a día alcanza con la semana, sin el ruido
 * de un mes entero. El toggle de la pantalla permite pasar a `CalendarioMes`
 * para navegar más lejos. Mismas celdas (`DiaCalendario`) que la vista
 * mensual, así alternar entre las dos no cambia el lenguaje visual.
 */
export function CalendarioSemana({
  fechaFoco,
  hoy,
  fechaSeleccionada,
  diasConComida,
  onSeleccionar,
  onCambiarSemana,
  cargando = false,
}: {
  /** Cualquier fecha "YYYY-MM-DD" dentro de la semana a mostrar. */
  fechaFoco: string;
  hoy: string;
  fechaSeleccionada: string | null;
  diasConComida: Set<string>;
  onSeleccionar: (fecha: string) => void;
  onCambiarSemana: (delta: -1 | 1) => void;
  cargando?: boolean;
}) {
  const dias = diasDeLaSemana(fechaFoco);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onCambiarSemana(-1)}
          aria-label="Semana anterior"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-ink">
          {fechaCorta(dias[0])} – {fechaCorta(dias[6])}
          {cargando && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-light" />}
        </p>
        <button
          type="button"
          onClick={() => onCambiarSemana(1)}
          aria-label="Semana siguiente"
          className="flex h-9 w-9 items-center justify-center rounded-full text-body transition-colors hover:bg-surface-high hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {dias.map((fecha, indice) => (
          <div key={fecha} className="flex flex-col items-center gap-1">
            <span className="text-[0.65rem] font-bold uppercase tracking-wide text-muted">
              {INICIALES_DIAS[indice]}
            </span>
            <DiaCalendario
              fecha={fecha}
              esHoy={fecha === hoy}
              seleccionado={fecha === fechaSeleccionada}
              tieneComida={diasConComida.has(fecha)}
              alto
              onSeleccionar={onSeleccionar}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
