"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Copy, ImageOff, MoreVertical, Plus } from "lucide-react";
import type { CategoriaNutricion } from "@/lib/nutricion";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { diaLargo } from "@/lib/fecha";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { IconoCategoria } from "./IconoCategoria";

/** "4 de 5 comidas planificadas": cuenta momentos del día cubiertos, no recetas (dos en el desayuno siguen siendo un desayuno). */
export function textoCobertura(cubiertas: number, total: number): string {
  return `${cubiertas} de ${total} ${total === 1 ? "comida planificada" : "comidas planificadas"}`;
}

/**
 * Detalle del día elegido en la vista Semana: una fila por momento del día
 * (desayuno → cena) con su ícono, la foto y el nombre de lo planificado. La
 * fila entera es el botón — abre las acciones de esa comida (ver
 * `AccionesComida`) o, si está vacía, directo el selector de recetas.
 *
 * Si un momento tiene más de una receta, cada una es su propia fila y el
 * nombre de la categoría se muestra sólo en la primera: repetirlo se leía
 * como dos desayunos distintos y no como un desayuno con dos cosas.
 */
export function DetalleDiaSemana({
  fecha,
  categorias,
  comidasPorCategoria,
  onAbrirComida,
  onAgregar,
  onCopiar,
}: {
  fecha: string;
  categorias: CategoriaNutricion[];
  comidasPorCategoria: Map<string, ComidaAgenda[]>;
  onAbrirComida: (categoria: CategoriaNutricion, comida: ComidaAgenda) => void;
  onAgregar: (categoria: CategoriaNutricion) => void;
  /** Ausente si el día no tiene nada que copiar. */
  onCopiar?: () => void;
}) {
  const cubiertas = categorias.filter((c) => (comidasPorCategoria.get(c.id)?.length ?? 0) > 0).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3 px-1">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-extrabold leading-tight text-ink">{diaLargo(fecha)}</h2>
          <p className="text-sm text-muted">{textoCobertura(cubiertas, categorias.length)}</p>
        </div>
        {onCopiar && <MenuDia onCopiar={onCopiar} />}
      </div>

      <div className="flex flex-col gap-2">
        {categorias.map((categoria) => {
          const comidas = comidasPorCategoria.get(categoria.id) ?? [];
          if (comidas.length === 0) {
            return (
              <FilaComida key={categoria.id} categoria={categoria} mostrarCategoria onClick={() => onAgregar(categoria)}>
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-muted/40 text-muted">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-muted/60">
                    <Plus className="h-4 w-4" />
                  </span>
                </span>
                <span className="flex-1 text-sm font-bold text-body">Agregar una comida</span>
              </FilaComida>
            );
          }
          return comidas.map((comida, indice) => (
            <FilaComida
              key={comida.id}
              categoria={categoria}
              mostrarCategoria={indice === 0}
              planificada
              onClick={() => onAbrirComida(categoria, comida)}
            >
              {comida.receta ? (
                <ImagenReceta
                  src={comida.receta.imagenUrl}
                  alt=""
                  sizes="64px"
                  className="h-16 w-16 shrink-0 rounded-lg"
                />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface-high text-muted">
                  <ImageOff className="h-5 w-5" />
                </span>
              )}
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
                  {comida.receta?.nombre ?? "Receta ya no disponible"}
                </span>
                {comida.receta && comida.receta.etiquetas.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {comida.receta.etiquetas.slice(0, 2).map((etiqueta) => (
                      <span
                        key={etiqueta.id}
                        className="rounded-full bg-surface-high px-2 py-0.5 text-[0.6875rem] font-semibold text-body"
                      >
                        {etiqueta.nombre}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            </FilaComida>
          ));
        })}
      </div>
    </div>
  );
}

function FilaComida({
  categoria,
  mostrarCategoria,
  planificada = false,
  onClick,
  children,
}: {
  categoria: CategoriaNutricion;
  mostrarCategoria: boolean;
  planificada?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={planificada ? undefined : `Agregar ${categoria.nombre.toLowerCase()}`}
      className={`relative flex items-center gap-2.5 rounded-xl border p-2 text-left ${planificada ? "fondo-fila-planificada border-verde/30" : "fondo-fila-vacia border-surface-high"} outline-none transition-colors hover:border-verde/60 focus-visible:ring-2 focus-visible:ring-verde-light`}
    >
      <span className="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center">
        {mostrarCategoria && (
          <>
            <IconoCategoria slug={categoria.slug} className="h-5 w-5 text-body" />
            <span className="w-full truncate text-[0.6875rem] font-semibold text-body">{categoria.nombre}</span>
          </>
        )}
      </span>
      {children}
      {/* La flecha va centrada en vertical; el tilde de "planificada" vive en
          la esquina, así no la empuja. */}
      <span className="flex w-5 shrink-0 items-center justify-center self-stretch">
        <ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />
      </span>
      {planificada && (
        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-verde-light text-night">
          <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
          <span className="sr-only">Planificada</span>
        </span>
      )}
    </button>
  );
}

/** Menú ⋮ del encabezado del día. Hoy tiene una sola opción, pero deja lugar sin sumar botones al título. */
function MenuDia({ onCopiar }: { onCopiar: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alTocarAfuera(e: PointerEvent) {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false);
    }
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") setAbierto(false);
    }
    document.addEventListener("pointerdown", alTocarAfuera);
    window.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("pointerdown", alTocarAfuera);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  return (
    <div ref={contenedor} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-label="Más opciones del día"
        aria-haspopup="menu"
        aria-expanded={abierto}
        className="flex h-9 w-9 items-center justify-center rounded-full text-body outline-none transition-colors hover:bg-surface-high hover:text-ink focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <MoreVertical className="h-5 w-5" />
      </button>
      {abierto && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 min-w-48 rounded-lg border border-surface-high bg-surface p-1 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAbierto(false);
              onCopiar();
            }}
            className="flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2.5 text-left text-sm font-bold text-ink outline-none transition-colors hover:bg-surface-high focus-visible:bg-surface-high"
          >
            <Copy className="h-4 w-4 text-verde-light" />
            Copiar comidas a otro día
          </button>
        </div>
      )}
    </div>
  );
}
