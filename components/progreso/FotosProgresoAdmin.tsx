"use client";

import { Camera } from "lucide-react";
import { agruparTomas, type FotoProgreso } from "@/lib/fotos-progreso";
import { ComparadorTomas } from "./ComparadorTomas";
import { GaleriaTomas } from "./GaleriaTomas";

/**
 * Fotos de progreso en la ficha del alumno (panel admin). Sólo lectura: las
 * sube y las borra el alumno desde su Historial.
 */
export function FotosProgresoAdmin({ fotos }: { fotos: FotoProgreso[] }) {
  const tomas = agruparTomas(fotos);

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5 lg:col-span-2">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <Camera className="h-5 w-5 text-blue-light" />
        Fotos de progreso
      </h2>

      {tomas.length === 0 ? (
        <p className="text-sm text-muted">Todavía no subió fotos de progreso.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {tomas.length >= 2 && (
            <div className="flex flex-col gap-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">Comparar</h3>
              <ComparadorTomas tomas={tomas} />
            </div>
          )}
          <div className="flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
              {tomas.length === 1 ? "1 toma" : `${tomas.length} tomas`}
            </h3>
            <GaleriaTomas tomas={tomas} />
          </div>
        </div>
      )}
    </section>
  );
}
