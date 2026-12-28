"use client";

import { ChevronLeft } from "lucide-react";
import type { CronometroSesion as Cronometro } from "@/lib/cronometro-sesion";
import { SobreProfe } from "@/components/ritmo/SobreProfe";
import { CronometroSesion } from "./CronometroSesion";

/** El avance de cada ejercicio (0 a 1), agrupado por bloque. */
export type AvanceBloque = { id: string; ejercicios: { id: string; avance: number; activo: boolean }[] };

/**
 * Lo que queda fijo arriba mientras se entrena: qué día es, cuánto va y el
 * cronómetro. La flecha vuelve al día (portada, semana, navegación) sin perder
 * nada de lo cargado.
 */
export function CabeceraSesion({
  titulo,
  hechos,
  total,
  bloques,
  cronometro,
  onCambiarCronometro,
  onSalir,
}: {
  titulo: string;
  hechos: number;
  total: number;
  bloques: AvanceBloque[];
  cronometro: Cronometro | null;
  onCambiarCronometro: (cronometro: Cronometro | null) => void;
  onSalir: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 -mx-4 flex flex-col gap-3 bg-night px-4 pb-3 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:mx-0 sm:px-0 lg:pt-6">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSalir}
          aria-label="Volver al día"
          className="-ml-2 flex h-12 w-10 shrink-0 items-center justify-center rounded-lg text-ink outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ink"
        >
          <ChevronLeft className="h-7 w-7" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h1 className="truncate font-display text-[1.75rem] leading-none text-ink lg:text-4xl">{titulo}</h1>
          <p className="truncate text-sm text-muted" aria-live="polite">
            {hechos === total ? "¡Todo hecho!" : `${hechos} de ${total} ejercicios`}
          </p>
        </div>
        <CronometroSesion cronometro={cronometro} onCambiar={onCambiarCronometro} />
        <SobreProfe />
      </div>
      {/* Una franja por ejercicio, que se llena de verde serie a serie; el corte más ancho separa bloques. */}
      <div aria-hidden="true" className="flex gap-3">
        {bloques.map((bloque) => (
          <span key={bloque.id} className="flex gap-1" style={{ flex: bloque.ejercicios.length }}>
            {bloque.ejercicios.map((ej) => (
              <span
                key={ej.id}
                className={`relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full transition-colors duration-200 ${ej.activo ? "bg-ink" : "bg-surface-high"}`}
              >
                <span
                  className="absolute inset-0 origin-left bg-[var(--verde-hecho)] transition-transform duration-300 ease-[var(--ease-out-app)]"
                  style={{ transform: `scaleX(${ej.avance})` }}
                />
              </span>
            ))}
          </span>
        ))}
      </div>
    </header>
  );
}
