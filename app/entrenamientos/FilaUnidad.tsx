"use client";

import { Check, Timer } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { nombreDeGrupo } from "@/lib/agrupamiento";
import { etiquetaBloque } from "@/lib/bloques-cronometrados";
import { ejercicioHecho, seriesHechas, type Unidad } from "@/lib/recorrido-sesion";
import { kilosConComa, type ValoresCargados } from "@/lib/registro-serie";
import { mejorPeso } from "@/lib/progreso";
import { Toque } from "@/components/Toque";
import { Miniatura, objetivoCorto } from "@/components/ritmo/Sesion";

const Hecho = () => (
  <span className="fondo-hecho flex h-15 w-15 shrink-0 items-center justify-center rounded-full">
    <Check aria-label="Hecho" className="h-6 w-6" strokeWidth={3} />
  </span>
);

/** Un ejercicio (o biserie, o AMRAP) cerrado: una línea con su video en chico, su nombre y su objetivo. Tocarla lo abre. */
export function FilaUnidad({
  unidad,
  bloque,
  hecha,
  valores,
  ultimosRegistros,
  onAbrir,
}: {
  unidad: Unidad<EjercicioPlanificado>;
  bloque: BloquePlanificado;
  hecha: boolean;
  valores: ValoresCargados;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  onAbrir: () => void;
}) {
  const esGrupo = unidad.tipo === "series" && unidad.ejercicios.length > 1;
  return (
    <Toque
      onTocar={onAbrir}
      aria-expanded={false}
      className="-mx-2 flex cursor-pointer flex-col gap-1 rounded-xl p-2 outline-none transition-colors active:bg-surface focus-visible:ring-2 focus-visible:ring-blue-light [@media(hover:hover)]:hover:bg-surface"
    >
      {esGrupo && <span className="text-sm font-bold text-blue-light">{nombreDeGrupo(unidad.ejercicios.length)}, alternando</span>}
      {unidad.tipo === "reloj" ? (
        <span className="flex items-center gap-3">
          {hecha ? (
            <Hecho />
          ) : (
            <span className="flex h-15 w-15 shrink-0 items-center justify-center rounded-full bg-ambar-light text-night">
              <Timer className="h-6 w-6" strokeWidth={2.4} />
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={`font-display text-2xl leading-none ${hecha ? "text-muted" : "text-ink"}`}>{etiquetaBloque(bloque, bloque.ejercicios)}</span>
            <span className="line-clamp-2 text-sm leading-snug text-muted">{unidad.ejercicios.map((e) => e.nombre).join(", ")}</span>
          </span>
        </span>
      ) : (
        unidad.ejercicios.map((ej) => {
          const hechas = seriesHechas(ej, valores);
          const kilos = ej.sinPeso ? null : mejorPeso(ultimosRegistros[ej.ejercicioId]?.series ?? []);
          const lista = ejercicioHecho(ej, valores);
          const pie =
            hechas > 0 && !lista
              ? `${hechas} de ${ej.series} series`
              : [ej.bajadas && !lista && "Drop set", ej.porLado && "Por lado", kilos !== null && !lista && `Última vez ${kilosConComa(kilos)} kg`].filter(Boolean).join(" · ");
          return (
            <span key={ej.id} className="flex items-center gap-3">
              {lista ? <Hecho /> : <Miniatura ejercicio={ej} className="h-15 w-15" />}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`line-clamp-2 text-lg font-bold leading-tight ${lista ? "text-muted" : "text-ink"}`}>{ej.nombre}</span>
                {pie && <span className={`truncate text-sm ${hechas > 0 && !lista ? "font-semibold text-emerald-400" : "text-muted"}`}>{pie}</span>}
              </span>
              <span className={`shrink-0 text-right font-display text-2xl leading-none ${lista ? "text-muted" : "text-ink"}`}>{objetivoCorto(ej)}</span>
            </span>
          );
        })
      )}
    </Toque>
  );
}
