"use client";

import { useMemo, useState } from "react";
import { Search, Utensils } from "lucide-react";
import type { CategoriaNutricion, RecetaNutricion } from "@/lib/nutricion";
import { introDeRecetas } from "@/lib/intro-recetas";
import { normalizarTexto } from "@/lib/texto";
import { RecetaCard } from "@/components/nutricion/RecetaCard";
import { SugerirReceta } from "./SugerirReceta";

const TODAS = "todas";

export function ExploradorRecetas({
  recetas,
  categorias,
  conBusqueda = false,
  objetivo,
}: {
  recetas: RecetaNutricion[];
  categorias: CategoriaNutricion[];
  conBusqueda?: boolean;
  /** Slug del objetivo de la página, para elegir la intro de la categoría (`lib/intro-recetas.ts`). */
  objetivo?: string;
}) {
  const [categoria, setCategoria] = useState(TODAS);
  const [busqueda, setBusqueda] = useState("");
  const categoriaElegida = categorias.find((item) => item.id === categoria);
  const intro = categoriaElegida ? introDeRecetas(categoriaElegida.slug, objetivo) : null;

  const visibles = useMemo(() => {
    const termino = normalizarTexto(busqueda.trim());
    return recetas.filter((receta) => {
      if (categoria !== TODAS && !receta.categorias.some((item) => item.id === categoria)) return false;
      if (!termino) return true;
      return normalizarTexto(
        `${receta.nombre} ${receta.descripcion} ${receta.etiquetas.map((item) => item.nombre).join(" ")}`,
      ).includes(termino);
    });
  }, [busqueda, categoria, recetas]);

  return (
    <div className="flex flex-col gap-5">
      {conBusqueda && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar por nombre o etiqueta…"
            aria-label="Buscar recetas"
            className="hover-field-verde w-full rounded-lg bg-surface py-3 pl-11 pr-4 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-verde-light"
          />
        </div>
      )}

      <div className="scroll-verde -mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="group" aria-label="Categorías">
        <Chip activo={categoria === TODAS} onClick={() => setCategoria(TODAS)}>Todas</Chip>
        {categorias.map((item) => (
          <Chip key={item.id} activo={categoria === item.id} onClick={() => setCategoria(item.id)}>
            {item.nombre === "Colación" ? "Colaciones" : `${item.nombre}s`}
          </Chip>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-ink">
          {categoriaElegida ? categoriaElegida.nombre : "Todas las categorías"}
        </p>
        <span className="text-xs text-muted">{visibles.length} {visibles.length === 1 ? "receta" : "recetas"}</span>
      </div>

      {intro && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface p-4 text-sm text-body">
          {intro.parrafos.map((parrafo) => <p key={parrafo}>{parrafo}</p>)}
          {intro.destacado && (
            <p className="rounded-md border-l-2 border-verde-light bg-surface-high/60 px-3 py-2">
              <span className="font-bold text-ink">{intro.destacado.titulo}</span> {intro.destacado.texto}
            </p>
          )}
        </div>
      )}

      {visibles.length > 0 ? (
        <div className="flex flex-col gap-2">
          {visibles.map((receta) => <RecetaCard key={receta.id} receta={receta} />)}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-surface p-8 text-center">
          <Utensils className="h-6 w-6 text-verde-light" />
          <p className="font-bold text-ink">No hay recetas para mostrar</p>
          <p className="text-sm text-muted">
            {busqueda.trim() ? "Probá con otra búsqueda o categoría." : "Todavía no se publicaron opciones en esta categoría."}
          </p>
        </div>
      )}

      <SugerirReceta />
    </div>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
        activo
          ? "border-verde bg-verde text-ink"
          : "border-surface-high bg-surface text-body hover:border-verde-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
