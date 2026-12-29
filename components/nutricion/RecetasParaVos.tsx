"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CategoriaNutricion, ObjetivoNutricion, RecetaNutricion } from "@/lib/nutricion";
import { recetasDe } from "@/lib/recetas-recomendadas";
import { IconoCategoria } from "@/app/nutricion/agenda/IconoCategoria";
import { MazoRecetas } from "./MazoRecetas";

/**
 * Lo primero de Nutrición: recetas del objetivo que va con el IMC del alumno,
 * abiertas en la comida de esta hora. De acá se entra directo a la receta.
 */
export function RecetasParaVos({
  objetivo,
  categorias,
  recetas,
  comidaInicial,
}: {
  objetivo: ObjetivoNutricion;
  categorias: CategoriaNutricion[];
  recetas: RecetaNutricion[];
  /** Slug de la comida con la que arranca (`comidaDeLaHora`). */
  comidaInicial: string;
}) {
  const [elegida, setElegida] = useState(comidaInicial);
  const comidas = categorias
    .map((categoria) => ({ categoria, recetas: recetasDe(recetas, objetivo.id, categoria.id) }))
    .filter((comida) => comida.recetas.length > 0);
  const comida = comidas.find((c) => c.categoria.slug === elegida) ?? comidas[0];
  if (!comida) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-4xl leading-none text-ink">Recetas para vos</h2>
        <p className="text-base text-body">Ideas para {objetivo.nombre.toLowerCase()}, según tu IMC.</p>
      </div>

      {/* Todas las comidas a la vista, sin deslizar de costado. */}
      <div className="flex gap-1 rounded-2xl bg-surface p-1" role="group" aria-label="Comida">
        {comidas.map(({ categoria }) => {
          const activa = categoria.id === comida.categoria.id;
          return (
            <button
              key={categoria.id}
              type="button"
              onClick={() => setElegida(categoria.slug)}
              aria-pressed={activa}
              className={`flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-xl text-[clamp(0.6875rem,3.4vw,0.8125rem)] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light sm:text-[0.9375rem] ${
                activa ? "bg-verde text-ink" : "text-body hover:text-ink"
              }`}
            >
              <IconoCategoria slug={categoria.slug} className="h-6 w-6" />
              {categoria.nombre}
            </button>
          );
        })}
      </div>

      {/* Con `key`, al cambiar de comida el mazo arranca de nuevo. */}
      <MazoRecetas key={comida.categoria.id} recetas={comida.recetas} objetivo={objetivo.nombre} />

      <Link
        prefetch={false}
        href={`/nutricion/objetivos/${objetivo.slug}`}
        className="group flex min-h-12 items-center justify-between gap-3 rounded-lg px-1 text-base font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        Más para {objetivo.nombre.toLowerCase()}
        <ArrowRight className="h-5 w-5 shrink-0 text-verde-light transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}
