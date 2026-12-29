"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CategoriaNutricion, ObjetivoNutricion, RecetaNutricion } from "@/lib/nutricion";
import { nombreSinObjetivo, recetasDe } from "@/lib/recetas-recomendadas";
import { ChipFiltro, comidaEnPlural } from "./ChipFiltro";
import { ImagenReceta } from "./ImagenReceta";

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

      <div className="scroll-verde -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-wrap lg:px-0 lg:pb-0" role="group" aria-label="Comida">
        {comidas.map(({ categoria }) => (
          <ChipFiltro key={categoria.id} activo={categoria.id === comida.categoria.id} onClick={() => setElegida(categoria.slug)}>
            {comidaEnPlural(categoria.nombre)}
          </ChipFiltro>
        ))}
      </div>

      {/* En el celular se deslizan de costado; en compu son dos filas de tres y el resto queda en el enlace de abajo.
          Con `key`, al cambiar de comida la tira vuelve al principio. */}
      <ul
        key={comida.categoria.id}
        className="scroll-verde -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0 lg:pb-0"
      >
        {comida.recetas.map((receta) => (
          <li key={receta.id} className="w-[62%] max-w-60 shrink-0 snap-start lg:w-auto lg:max-w-none lg:[&:nth-child(n+7)]:hidden">
            <Link
              prefetch={false}
              href={`/nutricion/recetas/${receta.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-[14px] tarjeta-luz outline-none transition-transform duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
            >
              <ImagenReceta src={receta.imagenUrl} alt="" sizes="240px" className="aspect-[4/3] w-full" />
              <span className="p-3.5 text-base font-bold leading-snug text-ink">
                {nombreSinObjetivo(receta.nombre, objetivo.nombre)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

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
