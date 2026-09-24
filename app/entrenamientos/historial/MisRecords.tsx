"use client";

import { useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import type { MarcaEjercicio } from "@/lib/progreso";
import { formatearPeso } from "@/lib/progreso";
import { fechaCorta } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";

const VISIBLES = 6;

/**
 * "Mis récords": la mejor marca de cada ejercicio en el que cargó kilos, cuándo
 * la logró y cómo le fue la última vez (ver `marcasPorEjercicio` en
 * lib/progreso.ts). Muestra los últimos entrenados y el resto detrás de "Ver
 * todos", para no hacer una lista de 40 ejercicios de entrada.
 */
export function MisRecords({ marcas }: { marcas: MarcaEjercicio[] }) {
  const [todos, setTodos] = useState(false);
  const visibles = todos ? marcas : marcas.slice(0, VISIBLES);

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(1, 3, RGB_CELESTE)}>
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
          <ul className="flex flex-col gap-2">
            {visibles.map((marca) => {
              const enSuMejor = marca.ultimoPeso >= marca.mejorPeso;
              return (
                <li key={marca.ejercicioId} className="flex items-center gap-3 rounded-lg bg-surface-high px-3.5 py-3">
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
          </ul>
          {marcas.length > VISIBLES && (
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
