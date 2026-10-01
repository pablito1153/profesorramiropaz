"use client";

import { useState } from "react";
import { ChevronDown, Search, Trophy, X } from "lucide-react";
import type { MarcaEjercicio } from "@/lib/progreso";
import { buscarMarcas, formatearPeso, MEJORES_MARCAS } from "@/lib/progreso";
import { fechaCorta } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";

/**
 * "Mis récords": la mejor marca de cada ejercicio en el que cargó kilos, cuándo
 * la logró y cómo le fue la última vez (ver `marcasPorEjercicio` en
 * lib/progreso.ts). De entrada muestra las 5 con más kilos, de mayor a menor;
 * el buscador trae todos los ejercicios que coinciden ("sent" → todas las
 * sentadillas) y "Ver todos" despliega la lista completa, también por kilos.
 */
export function MisRecords({ marcas }: { marcas: MarcaEjercicio[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [todos, setTodos] = useState(false);

  const buscando = busqueda.trim().length > 0;
  const visibles = buscarMarcas(marcas, busqueda, todos ? Infinity : MEJORES_MARCAS);
  // Con 5 o menos ya se ven todas: ni buscador ni "Ver todos".
  const hayMas = marcas.length > MEJORES_MARCAS;

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(0, 3, RGB_CELESTE)}>
      <div className="flex items-center gap-2">
        <Trophy className="h-5 w-5 text-celeste-light" />
        <h2 className="text-lg font-bold text-ink">Mis récords</h2>
      </div>

      {marcas.length === 0 ? (
        <p className="rounded-lg bg-surface-high p-5 text-sm leading-relaxed text-muted">
          Cuando cargues los kilos de tus series, acá vas a ver tu mejor marca en cada ejercicio.
        </p>
      ) : (
        <>
          {hayMas && (
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
              <span className="sr-only">Buscar un ejercicio en tus récords</span>
              {/* 16px (`text-base`): con menos, Safari en iPhone hace zoom al tocar el campo. */}
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar ejercicio…"
                autoComplete="off"
                enterKeyHint="search"
                className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-9 pr-10 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-celeste-light [&::-webkit-search-cancel-button]:hidden"
              />
              {buscando && (
                <button
                  type="button"
                  onClick={() => setBusqueda("")}
                  aria-label="Borrar búsqueda"
                  className="absolute right-1.5 flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          )}

          {/* Sin resultados lo dice el mensaje de abajo: el "0 ejercicios" sobraría. */}
          {visibles.length > 0 && (
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted" aria-live="polite">
              {buscando
                ? `${visibles.length} ${visibles.length === 1 ? "ejercicio" : "ejercicios"}`
                : todos || !hayMas
                  ? "Todas tus marcas, de más a menos kilos"
                  : `Tus ${MEJORES_MARCAS} mejores marcas`}
            </p>
          )}

          {visibles.length === 0 ? (
            <p className="rounded-lg bg-surface-high p-5 text-sm leading-relaxed text-muted" aria-live="polite">
              No tenés récords de ejercicios que coincidan con “{busqueda.trim()}”.
            </p>
          ) : (
            <ol className="flex flex-col gap-2">
              {visibles.map((marca, indice) => {
                const enSuMejor = marca.ultimoPeso >= marca.mejorPeso;
                return (
                  <li key={marca.ejercicioId} className="flex items-center gap-3 rounded-lg bg-surface-high px-3.5 py-3">
                    {/* El puesto sólo tiene sentido en el ranking, no en una búsqueda. */}
                    {!buscando && (
                      <span className="w-5 shrink-0 text-center font-display text-xl leading-none text-muted" aria-hidden="true">
                        {indice + 1}
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-bold text-ink" title={marca.nombre}>
                        {marca.nombre}
                      </span>
                      <span className="text-xs text-muted">
                        {enSuMejor
                          ? `En tu mejor marca · ${fechaCorta(marca.ultimaFecha)}`
                          : `Última vez ${formatearPeso(marca.ultimoPeso)} · ${fechaCorta(marca.ultimaFecha)}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <span className="flex items-center gap-1 font-display text-2xl leading-none text-celeste-light">
                        <Trophy className="h-3.5 w-3.5" />
                        {formatearPeso(marca.mejorPeso)}
                      </span>
                      <span className="text-[0.6875rem] text-muted">el {fechaCorta(marca.fechaMejor)}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {hayMas && !buscando && (
            <button
              type="button"
              onClick={() => setTodos((v) => !v)}
              aria-expanded={todos}
              className="flex items-center justify-center gap-1.5 self-center rounded-full border border-celeste-light/30 px-4 py-2 text-xs font-bold text-celeste-light transition-colors hover:bg-celeste-light/10"
            >
              {todos ? "Ver menos" : `Ver todos (${marcas.length})`}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${todos ? "rotate-180" : ""}`} />
            </button>
          )}
        </>
      )}
    </section>
  );
}
