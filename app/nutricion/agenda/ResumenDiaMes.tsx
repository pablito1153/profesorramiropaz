"use client";

import { Check, ChevronRight, ImageOff, Plus, Utensils } from "lucide-react";
import type { CategoriaNutricion } from "@/lib/nutricion";
import { esComidaLibre, nombreDeComida } from "@/lib/comida-libre";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { diaLargo } from "@/lib/fecha";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { textoCobertura } from "./DetalleDiaSemana";

/**
 * Resumen del día elegido en la vista Mes: el mes ya ocupa casi toda la
 * pantalla, así que en vez de la lista completa va una tira de fotos, una
 * por momento del día. La flecha lleva a la vista Semana en ese mismo día,
 * que es donde está el detalle con nombres y etiquetas.
 *
 * Si un momento tiene más de una receta se muestra la primera con un "+N":
 * tocarla abre las acciones de esa primera, y el resto se maneja desde la
 * vista Semana.
 */
export function ResumenDiaMes({
  fecha,
  categorias,
  comidasPorCategoria,
  onAbrirComida,
  onAgregar,
  onVerDetalle,
}: {
  fecha: string;
  categorias: CategoriaNutricion[];
  comidasPorCategoria: Map<string, ComidaAgenda[]>;
  onAbrirComida: (categoria: CategoriaNutricion, comida: ComidaAgenda) => void;
  onAgregar: (categoria: CategoriaNutricion) => void;
  onVerDetalle: () => void;
}) {
  const cubiertas = categorias.filter((c) => (comidasPorCategoria.get(c.id)?.length ?? 0) > 0).length;

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={onVerDetalle}
        aria-label={`Ver el detalle de ${diaLargo(fecha)}`}
        className="flex items-center justify-between gap-3 rounded-lg px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span className="flex flex-col gap-1">
          <span className="text-lg font-extrabold leading-tight text-ink">{diaLargo(fecha)}</span>
          <span className="text-sm text-muted">{textoCobertura(cubiertas, categorias.length)}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-body" aria-hidden="true" />
      </button>

      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${categorias.length}, minmax(0, 1fr))` }}
      >
        {categorias.map((categoria) => {
          const comidas = comidasPorCategoria.get(categoria.id) ?? [];
          const primera = comidas[0];
          return (
            <button
              key={categoria.id}
              type="button"
              onClick={() => (primera ? onAbrirComida(categoria, primera) : onAgregar(categoria))}
              aria-label={
                primera
                  ? `${categoria.nombre}: ${nombreDeComida(primera)}`
                  : `Agregar ${categoria.nombre.toLowerCase()}`
              }
              className="group flex min-w-0 flex-col items-center gap-1.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
            >
              <span className="relative block aspect-square w-full">
                {primera ? (
                  <>
                    {primera.receta ? (
                      <ImagenReceta
                        src={primera.receta.imagenUrl}
                        alt=""
                        sizes="72px"
                        className="h-full w-full rounded-lg"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center rounded-lg bg-surface-high text-muted">
                        {esComidaLibre(primera) ? (
                          <Utensils className="h-4 w-4 text-verde-light" />
                        ) : (
                          <ImageOff className="h-4 w-4" />
                        )}
                      </span>
                    )}
                    <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-verde-light text-night ring-2 ring-surface">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                    </span>
                    {comidas.length > 1 && (
                      <span className="absolute left-1 top-1 rounded-full bg-night/80 px-1.5 text-[0.625rem] font-bold leading-4 text-ink">
                        +{comidas.length - 1}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-muted/40 text-muted transition-colors group-hover:border-verde-light group-hover:text-verde-light">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border border-current">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-[0.6875rem] font-semibold text-body">
                {categoria.nombre}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Referencia de los puntitos del calendario, sólo en la vista Mes (donde el contador de cada día no está a la vista). */
export function LeyendaPuntos() {
  return (
    <div className="flex items-center gap-5 rounded-lg bg-surface px-4 py-3 text-xs text-muted">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-verde-light" />
        Comida planificada
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-muted/40" />
        Sin planificar
      </span>
    </div>
  );
}
