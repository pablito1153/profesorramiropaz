"use client";

import { Search } from "lucide-react";
import { FILTROS, type Filtro } from "./tipos";

/**
 * Buscador y chips de estado. Los conteos van en el chip a propósito: son los
 * que dejan ver de un vistazo si hay algo urgente sin tener que ordenar la
 * tabla por vencimiento.
 *
 * Un chip con conteo 0 se muestra igual (apagado, no se esconde): que "Vencidos
 * 0" esté ahí es información — si desapareciera, no se sabría si es que no hay
 * o que el filtro no existe.
 */
export function FiltrosAlumnos({
  busqueda,
  onBuscar,
  filtro,
  onFiltrar,
  conteos,
}: {
  busqueda: string;
  onBuscar: (valor: string) => void;
  filtro: Filtro;
  onFiltrar: (valor: Filtro) => void;
  conteos: Record<Filtro, number>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <label className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
        <span className="sr-only">Buscar alumno</span>
        <input
          type="search"
          value={busqueda}
          onChange={(e) => onBuscar(e.target.value)}
          placeholder="Buscar por nombre o email…"
          className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-9 pr-3 text-sm text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        {FILTROS.map(({ valor, label }) => {
          const activo = filtro === valor;
          return (
            <button
              key={valor}
              type="button"
              aria-pressed={activo}
              onClick={() => onFiltrar(valor)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                activo ? "bg-blue text-ink" : "bg-surface-high text-body hover:text-ink"
              }`}
            >
              {label}
              <span className={activo ? "text-ink/70" : "text-muted"}>{conteos[valor]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
