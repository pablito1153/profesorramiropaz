"use client";

import { useState } from "react";
import { ChevronRight, Repeat } from "lucide-react";
import { describirDias, formatearDuracion, nombreActividad, type ActividadFija } from "@/lib/actividades-extra";
import { HojaActividad, IconoActividad } from "./HojaActividad";

/**
 * Las actividades fijas del alumno ("Rugby · Martes y jueves · 2 h"), debajo
 * del botón de registrar en "Esta semana". Tocar una abre la hoja para
 * editarla o dejar de repetirla. Sin fijas no muestra nada: se crean desde la
 * misma hoja de registro, con "Se repite cada semana".
 */
export function ActividadesFijas({ fijas, hoyISO }: { fijas: ActividadFija[]; hoyISO: string }) {
  const [editando, setEditando] = useState<ActividadFija | null>(null);

  if (fijas.length === 0) return null;

  return (
    <div className="flex flex-col gap-1">
      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Repeat className="h-3.5 w-3.5 text-ambar-light" aria-hidden="true" />
        Todas las semanas
      </h3>
      <ul className="flex flex-col">
        {fijas.map((f) => (
          <li key={f.id} className="border-b border-surface-high/70 last:border-b-0">
            <button
              type="button"
              onClick={() => setEditando(f)}
              className="group flex w-full items-center gap-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ambar-light"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ambar-light/15 text-ambar-light">
                <IconoActividad tipo={f.tipo} className="h-4 w-4" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold text-ink">{nombreActividad(f.tipo, f.nombre)}</span>
                <span className="truncate text-xs text-muted">
                  {describirDias(f.diasSemana)} · {formatearDuracion(f.duracionMinutos)}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
            </button>
          </li>
        ))}
      </ul>
      <HojaActividad
        abierto={editando !== null}
        onCerrar={() => setEditando(null)}
        hoyISO={hoyISO}
        actividad={null}
        fija={editando}
      />
    </div>
  );
}
