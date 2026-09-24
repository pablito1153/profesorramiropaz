"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Search, Utensils } from "lucide-react";
import type { CategoriaNutricion, RecetaNutricion } from "@/lib/nutricion";
import { normalizarTexto } from "@/lib/texto";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { HojaInferior } from "@/components/HojaInferior";

const TODAS = "todas";
/** Chips de etiqueta visibles antes de "+N más" — más de esto y la mayoría queda escondida detrás de un scroll horizontal sin ninguna señal de que existen. */
const LIMITE_ETIQUETAS = 4;

/**
 * Bottom sheet para elegir qué receta va en una categoría de comida
 * (desayuno/almuerzo/etc.) de un día de la Agenda. Filtra client-side el
 * catálogo que ya se trajo para toda la sección — no dispara una consulta
 * nueva por categoría. Los chips de etiqueta salen de las etiquetas que
 * realmente aparecen entre las recetas compatibles, no de una lista fija.
 */
export function SelectorReceta({
  abierto,
  categoria,
  recetas,
  guardando,
  /** Receta ya cargada en esta comida (al "Cambiar"), para marcarla en la lista — sin esto, cambiar una comida mostraba la misma lista sin forma de recordar qué había elegido antes. */
  recetaActualId,
  onSeleccionar,
  onCerrar,
}: {
  abierto: boolean;
  categoria: CategoriaNutricion | null;
  recetas: RecetaNutricion[];
  guardando: boolean;
  recetaActualId?: string;
  onSeleccionar: (recetaId: string) => void;
  onCerrar: () => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [etiquetaFiltro, setEtiquetaFiltro] = useState(TODAS);
  const [verTodasEtiquetas, setVerTodasEtiquetas] = useState(false);

  const compatibles = useMemo(
    () => (categoria ? recetas.filter((r) => r.categorias.some((c) => c.id === categoria.id)) : []),
    [recetas, categoria],
  );

  const etiquetasDisponibles = useMemo(() => {
    const vistas = new Map<string, { id: string; nombre: string; orden: number }>();
    for (const receta of compatibles) {
      for (const etiqueta of receta.etiquetas) vistas.set(etiqueta.id, etiqueta);
    }
    return [...vistas.values()].sort((a, b) => a.orden - b.orden);
  }, [compatibles]);

  const visibles = useMemo(() => {
    const termino = normalizarTexto(busqueda.trim());
    return compatibles.filter((receta) => {
      if (etiquetaFiltro !== TODAS && !receta.etiquetas.some((e) => e.id === etiquetaFiltro)) return false;
      if (!termino) return true;
      return normalizarTexto(`${receta.nombre} ${receta.etiquetas.map((e) => e.nombre).join(" ")}`).includes(
        termino,
      );
    });
  }, [compatibles, busqueda, etiquetaFiltro]);

  function cerrar() {
    setBusqueda("");
    setEtiquetaFiltro(TODAS);
    setVerTodasEtiquetas(false);
    onCerrar();
  }

  if (!categoria) return null;

  return (
    <HojaInferior abierto={abierto} etiqueta={`Elegir ${categoria.nombre.toLowerCase()}`} onCerrar={cerrar}>
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">
            {recetaActualId ? "Cambiar comida" : "Elegir comida"}
          </p>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
            {categoria.nombre}
          </h2>
        </div>

        {compatibles.length > 0 && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o etiqueta…"
                aria-label="Buscar recetas"
                className="hover-field-verde w-full rounded-lg bg-surface py-2.5 pl-10 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-verde-light"
              />
            </div>

            {etiquetasDisponibles.length > 0 && (
              <div className="scroll-verde -mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Filtrar por etiqueta">
                <Chip activo={etiquetaFiltro === TODAS} onClick={() => setEtiquetaFiltro(TODAS)}>
                  Todas
                </Chip>
                {(verTodasEtiquetas ? etiquetasDisponibles : etiquetasDisponibles.slice(0, LIMITE_ETIQUETAS)).map(
                  (etiqueta) => (
                    <Chip
                      key={etiqueta.id}
                      activo={etiquetaFiltro === etiqueta.id}
                      onClick={() => setEtiquetaFiltro(etiqueta.id)}
                    >
                      {etiqueta.nombre}
                    </Chip>
                  ),
                )}
                {!verTodasEtiquetas && etiquetasDisponibles.length > LIMITE_ETIQUETAS && (
                  <Chip activo={false} onClick={() => setVerTodasEtiquetas(true)}>
                    +{etiquetasDisponibles.length - LIMITE_ETIQUETAS} más
                  </Chip>
                )}
              </div>
            )}
          </>
        )}

        {compatibles.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg bg-surface p-8 text-center">
            <Utensils className="h-6 w-6 text-verde-light" />
            <p className="font-bold text-ink">Todavía no hay recetas para {categoria.nombre.toLowerCase()}</p>
            <p className="text-sm text-muted">Probá con otra comida por ahora.</p>
          </div>
        ) : visibles.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg bg-surface p-8 text-center">
            <Search className="h-6 w-6 text-verde-light" />
            <p className="font-bold text-ink">No encontramos ninguna receta</p>
            <p className="text-sm text-muted">Probá con otro nombre, o con otra etiqueta.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 pb-1">
            {visibles.map((receta) => {
              const esActual = receta.id === recetaActualId;
              return (
                <button
                  key={receta.id}
                  type="button"
                  disabled={guardando}
                  onClick={() => onSeleccionar(receta.id)}
                  aria-pressed={esActual}
                  className={`flex items-center gap-3 rounded-lg border p-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light disabled:opacity-60 ${
                    esActual ? "border-verde-light bg-verde-light/10" : "border-surface bg-surface hover:border-verde-light"
                  }`}
                >
                  <ImagenReceta
                    src={receta.imagenUrl}
                    alt={receta.imagenUrl ? receta.nombre : ""}
                    sizes="56px"
                    className="h-14 w-14 shrink-0 rounded-md"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-extrabold text-ink">{receta.nombre}</span>
                      {esActual && (
                        <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-verde-light/15 px-1.5 py-0.5 text-[0.6875rem] font-bold text-verde-light">
                          <Check className="h-3 w-3" />
                          Actual
                        </span>
                      )}
                    </span>
                    {receta.etiquetas.length > 0 && (
                      <span className="flex flex-wrap gap-1">
                        {receta.etiquetas.slice(0, 2).map((etiqueta) => (
                          <span
                            key={etiqueta.id}
                            className="rounded-full bg-surface-high px-2 py-0.5 text-[0.6875rem] font-bold text-body"
                          >
                            {etiqueta.nombre}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  {guardando && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-verde-light" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </HojaInferior>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
        activo
          ? "border-verde bg-verde text-ink"
          : "border-surface bg-surface text-body hover:border-verde-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
