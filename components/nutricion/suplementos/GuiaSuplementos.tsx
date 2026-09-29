"use client";

import { useState } from "react";
import { nombreCortoFamilia } from "./familia";
import { TarjetaSuplemento, type SuplementoResumido } from "./TarjetaSuplemento";

/**
 * Grilla de la guía con chips para filtrar por familia. Las familias salen de
 * las fichas mismas, en el orden en que aparecen (el `orden` del admin).
 */
export function GuiaSuplementos({ suplementos }: { suplementos: SuplementoResumido[] }) {
  const familias = [...new Set(suplementos.map((s) => s.categoria))];
  const [familia, setFamilia] = useState<string | null>(null);
  const visibles = familia ? suplementos.filter((s) => s.categoria === familia) : suplementos;

  const chip = (activo: boolean) =>
    `rounded-full px-3.5 py-2 text-xs font-bold transition-colors ${
      activo ? "bg-verde text-ink" : "border border-surface-high text-body hover:border-verde-light hover:text-ink"
    }`;

  return (
    <section className="flex flex-col gap-4" aria-label="Suplementos">
      {familias.length > 1 && (
        // En varias filas y no con scroll horizontal: son pocas familias y así se ven todas.
        <div role="group" aria-label="Filtrar por familia" className="flex flex-wrap justify-center gap-2 lg:justify-start">
          <button type="button" aria-pressed={familia === null} onClick={() => setFamilia(null)} className={chip(familia === null)}>
            Todos
          </button>
          {familias.map((f) => (
            <button key={f} type="button" aria-pressed={familia === f} onClick={() => setFamilia(f)} className={chip(familia === f)}>
              {nombreCortoFamilia(f)}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {visibles.map((s) => (
          <TarjetaSuplemento key={s.slug} suplemento={s} />
        ))}
      </div>
    </section>
  );
}
