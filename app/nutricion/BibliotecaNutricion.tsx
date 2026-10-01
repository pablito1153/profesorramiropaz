"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BicepsFlexed,
  BookOpen,
  Heart,
  Info,
  Plus,
  Search,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ObjetivoNutricion, RecetaNutricion } from "@/lib/nutricion";
import { normalizarTexto } from "@/lib/texto";
import { RecetaCard } from "@/components/nutricion/RecetaCard";
import { ModalDisclaimerNutricion } from "@/components/nutricion/ModalDisclaimerNutricion";

const ICONOS: Record<string, LucideIcon> = {
  "descenso-de-peso": ArrowDown,
  "ganar-masa-muscular": BicepsFlexed,
  mantenimiento: Heart,
  suplementacion: Plus,
};

const DESCRIPCIONES: Record<string, string> = {
  "descenso-de-peso": "Comidas livianas, saciantes y nutritivas.",
  "ganar-masa-muscular": "Más proteína, más energía, mejores resultados.",
  mantenimiento: "Salud, energía y buenos hábitos a largo plazo.",
  suplementacion: "Qué es cada suplemento, para qué sirve, cuándo y cuánto.",
};

/** Fotos de fondo de cada tarjeta de objetivo — public/objetivos/, comprimidas a WebP. Fijas por slug, no vienen de la base: los 4 objetivos son datos de semilla, no algo que el admin cree/edite. */
const IMAGENES: Record<string, string> = {
  "descenso-de-peso": "/objetivos/descenso-de-peso.webp",
  "ganar-masa-muscular": "/objetivos/ganar-masa-muscular.webp",
  mantenimiento: "/objetivos/mantenimiento.webp",
  suplementacion: "/objetivos/suplementacion.webp",
};

export function BibliotecaNutricion({
  objetivos,
  recetas,
}: {
  objetivos: ObjetivoNutricion[];
  recetas: RecetaNutricion[];
}) {
  const [busqueda, setBusqueda] = useState("");
  const [infoAbierto, setInfoAbierto] = useState(false);
  const resultados = useMemo(() => {
    const termino = normalizarTexto(busqueda.trim());
    if (!termino) return [];
    return recetas.filter((receta) =>
      normalizarTexto(
        `${receta.nombre} ${receta.descripcion} ${receta.etiquetas.map((item) => item.nombre).join(" ")}`,
      ).includes(termino),
    );
  }, [busqueda, recetas]);

  return (
    <div className="flex flex-col gap-8">
      {/* Buscador y "Ver todas las recetas" en una sola tarjeta: son las dos
          formas de llegar a una receta sin pasar por un objetivo. La franja de
          abajo se esconde mientras se busca, porque ahí mandan los resultados. */}
      <div className="overflow-hidden rounded-lg border border-surface-high bg-surface transition-[border-color,box-shadow] duration-200 has-[input:hover]:border-verde-light/45 has-[input:focus]:border-verde-light/60 has-[input:focus]:ring-2 has-[input:focus]:ring-verde-light/40">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar una receta…"
            aria-label="Buscar recetas"
            className="w-full bg-transparent py-4 pl-12 pr-4 text-base text-ink outline-none placeholder:text-muted"
          />
        </div>
        {!busqueda.trim() && (
          <Link
            prefetch={false}
            href="/nutricion/todas"
            className="group flex items-center gap-3 border-t border-surface-high px-4 py-3.5 outline-none transition-colors hover:bg-surface-high/60 focus-visible:bg-surface-high/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-verde-light"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-verde/30 text-verde-light">
              <BookOpen className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold text-ink">Ver todas las recetas</span>
              <span className="block text-xs text-muted">
                {recetas.length} {recetas.length === 1 ? "receta" : "recetas"} · sin elegir un objetivo
              </span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0 text-verde-light transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>

      {busqueda.trim() ? (
        <section className="flex flex-col gap-3" aria-live="polite">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-lg font-extrabold text-ink">Resultados</h2>
            <span className="text-xs text-muted">
              {resultados.length} {resultados.length === 1 ? "receta" : "recetas"}
            </span>
          </div>
          {resultados.length > 0 ? (
            <div className="flex flex-col gap-2">
              {resultados.map((receta) => <RecetaCard key={receta.id} receta={receta} />)}
            </div>
          ) : (
            <EstadoVacio
              titulo="No encontramos esa receta"
              texto="Probá con otro nombre o con una característica, por ejemplo “fácil”."
            />
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Elegí tu enfoque</p>
              <h2 className="mt-1 text-lg font-extrabold text-ink">¿Por dónde querés empezar?</h2>
            </div>
            <button
              type="button"
              onClick={() => setInfoAbierto(true)}
              aria-label="Información sobre las recetas y recomendaciones"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted transition-[color,transform] hover:text-verde-light active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
            >
              <Info className="h-4 w-4" />
            </button>
          </div>

          {objetivos.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {objetivos.map((objetivo, indice) => {
                const Icono = ICONOS[objetivo.slug] ?? Utensils;
                const imagen = IMAGENES[objetivo.slug];
                return (
                  <Link
                    prefetch={false}
                    key={objetivo.id}
                    href={objetivo.slug === "suplementacion" ? "/nutricion/suplementacion" : `/nutricion/objetivos/${objetivo.slug}`}
                    className="group relative flex min-h-40 overflow-hidden rounded-lg border border-surface-high bg-surface p-4 outline-none transition-[transform,border-color] duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-verde-light"
                  >
                    {imagen && (
                      <Image
                        src={imagen}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 50vw, 260px"
                        className="object-cover"
                      />
                    )}
                    {/* Negro parejo al 30% entre la foto y el gradiente de marca: sin esto el texto claro se perdía contra las partes más brillantes de la foto. */}
                    {imagen && <span aria-hidden="true" className="absolute inset-0 bg-black/30" />}
                    {/* Siempre abajo a la izquierda, donde vive el nombre del objetivo: las 4 fotos tienen el plato (el foco) a la derecha, así que el gradiente no puede alternar de lado sin terminar tapando la comida en vez de darle fondo al texto. */}
                    <span
                      className={`absolute inset-0 ${
                        indice % 2 === 0
                          ? "bg-[radial-gradient(circle_at_10%_90%,rgb(63_107_76_/_38%),transparent_62%)]"
                          : "bg-[radial-gradient(circle_at_10%_90%,rgb(157_220_173_/_30%),transparent_62%)]"
                      }`}
                    />
                    <span className="relative flex w-full flex-col justify-between gap-6">
                      <span className="flex h-10 w-10 items-center justify-center rounded-md bg-verde text-ink shadow-[0_8px_24px_-8px_rgb(63_107_76_/_45%)]">
                        <Icono className="h-5 w-5" />
                      </span>
                      <span className="flex items-end justify-between gap-2">
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="text-left text-sm font-extrabold leading-tight text-ink sm:text-base">
                            {objetivo.nombre}
                          </span>
                          {DESCRIPCIONES[objetivo.slug] && (
                            <span className="text-left text-xs leading-snug text-body">
                              {DESCRIPCIONES[objetivo.slug]}
                            </span>
                          )}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-verde-light transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EstadoVacio titulo="Todavía no hay objetivos disponibles" texto="Volvé a intentar más tarde." />
          )}
        </section>
      )}

      <ModalDisclaimerNutricion abierto={infoAbierto} onCerrar={() => setInfoAbierto(false)} />
    </div>
  );
}

function EstadoVacio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg bg-surface p-8 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-md bg-surface-high text-verde-light">
        <Utensils className="h-5 w-5" />
      </span>
      <p className="font-bold text-ink">{titulo}</p>
      <p className="max-w-sm text-sm text-muted">{texto}</p>
    </div>
  );
}
