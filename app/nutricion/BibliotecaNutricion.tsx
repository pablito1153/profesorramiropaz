"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Info, Search, Utensils } from "lucide-react";
import type { ObjetivoNutricion, RecetaNutricion } from "@/lib/nutricion";
import { normalizarTexto } from "@/lib/texto";
import { TarjetaObjetivo } from "@/components/nutricion/TarjetaObjetivo";
import { RecetaCard } from "@/components/nutricion/RecetaCard";
import { ModalDisclaimerNutricion } from "@/components/nutricion/ModalDisclaimerNutricion";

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
      <div className="flex flex-col gap-1">
        <label className="relative flex items-center rounded-2xl bg-surface transition-shadow focus-within:ring-2 focus-within:ring-verde-light">
          <Search className="pointer-events-none absolute left-4 h-5 w-5 text-muted" />
          <span className="sr-only">Buscar recetas</span>
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar una receta…"
            className="w-full bg-transparent py-4 pl-12 pr-4 text-base text-ink outline-none placeholder:text-muted"
          />
        </label>
        {/* Se esconde mientras se busca: ahí mandan los resultados. */}
        {!busqueda.trim() && (
          <Link
            prefetch={false}
            href="/nutricion/todas"
            className="group flex min-h-12 items-center justify-between gap-3 rounded-lg px-1 outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
          >
            <span className="text-base font-bold text-ink">
              Ver todas las recetas <span className="font-normal text-muted">({recetas.length})</span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0 text-verde-light transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>

      {busqueda.trim() ? (
        <section className="flex flex-col gap-3" aria-live="polite">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-3xl uppercase leading-none text-ink">Resultados</h2>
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
            <h2 className="font-display text-3xl uppercase leading-none text-ink lg:text-4xl">¿Por dónde querés empezar?</h2>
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
              {objetivos.map((objetivo, indice) => (
                <TarjetaObjetivo
                  key={objetivo.id}
                  objetivo={objetivo}
                  ancha={indice === objetivos.length - 1 && indice % 2 === 0}
                />
              ))}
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
