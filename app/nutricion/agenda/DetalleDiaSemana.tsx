"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, Copy, ImageOff, MoreVertical, Plus } from "lucide-react";
import type { CategoriaNutricion } from "@/lib/nutricion";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { diaLargo } from "@/lib/fecha";
import { tramosCompletos } from "@/lib/linea-dia";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { IconoCategoria } from "./IconoCategoria";

/** "4 de 5 comidas planificadas": cuenta momentos del día cubiertos, no recetas (dos en el desayuno siguen siendo un desayuno). */
export function textoCobertura(cubiertas: number, total: number): string {
  return `${cubiertas} de ${total} ${total === 1 ? "comida planificada" : "comidas planificadas"}`;
}

/**
 * Detalle del día elegido en la vista Semana, como una línea del día: cada
 * momento (desayuno → cena) es un nodo con su ícono, unido al siguiente por un
 * tramo. El nodo se prende en verde cuando la comida está planificada y el
 * tramo entre dos comidas planificadas también, así el día se ve "armarse".
 * Arriba, un anillo con un segmento por comida resume cuánto falta.
 *
 * La fila entera es el botón — abre las acciones de esa comida (ver
 * `AccionesComida`) o, si está vacía, directo el selector de recetas.
 *
 * Si un momento tiene más de una receta, cada una es su propia fila y el nodo
 * y el nombre del momento van sólo en la primera: repetirlos se leía como dos
 * desayunos distintos y no como un desayuno con dos cosas.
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

  // Una entrada por fila dibujada (una comida vacía o cada receta planificada).
  const filas = categorias.flatMap((categoria) => {
    const comidas = comidasPorCategoria.get(categoria.id) ?? [];
    if (comidas.length === 0) return [{ categoria, comida: null as ComidaAgenda | null, primera: true }];
    return comidas.map((comida, indice) => ({ categoria, comida: comida as ComidaAgenda | null, primera: indice === 0 }));
  });
  const tramos = tramosCompletos(filas.map((f) => f.comida !== null));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-3">
          <AnilloDia cubiertas={cubiertas} total={categorias.length} />
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-extrabold leading-tight text-ink">{diaLargo(fecha)}</h2>
            <p className="text-sm text-muted">{textoCobertura(cubiertas, categorias.length)}</p>
          </div>
        </div>
        {onCopiar && <MenuDia onCopiar={onCopiar} />}
      </div>

      <ol className="flex flex-col gap-2">
        {filas.map((fila, i) => {
          const comida = fila.comida;
          return (
            <li key={comida?.id ?? fila.categoria.id} className="flex items-stretch gap-3">
              <Riel
                slug={fila.primera ? fila.categoria.slug : null}
                planificada={comida !== null}
                tramoArriba={i > 0 ? tramos[i - 1] : null}
                tramoAbajo={i < filas.length - 1 ? tramos[i] : null}
              />
              {comida ? (
                <FilaComida
                  planificada
                  etiqueta={fila.primera ? fila.categoria.nombre : null}
                  onClick={() => onAbrirComida(fila.categoria, comida)}
                >
                  <ContenidoPlanificado comida={comida} />
                </FilaComida>
              ) : (
                <FilaComida
                  etiqueta={fila.categoria.nombre}
                  ariaLabel={`Agregar ${fila.categoria.nombre.toLowerCase()}`}
                  onClick={() => onAgregar(fila.categoria)}
                >
                  <span className="flex-1 text-sm font-bold text-body">Agregar {fila.categoria.nombre.toLowerCase()}</span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-verde-light/40 text-verde-light">
                    <Plus className="h-4 w-4" />
                  </span>
                </FilaComida>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * La columna de la línea del día: el nodo del momento (o nada, en la segunda
 * receta de un mismo momento) y los medios tramos de arriba y abajo. Cada fila
 * dibuja su mitad del tramo, así se unen aunque las filas tengan alturas
 * distintas (una vacía es más baja que una con foto).
 */
function Riel({
  slug,
  planificada,
  tramoArriba,
  tramoAbajo,
}: {
  slug: string | null;
  planificada: boolean;
  /** null = no hay tramo (primera o última fila); true = tramo completo (verde). */
  tramoArriba: boolean | null;
  tramoAbajo: boolean | null;
}) {
  const colorTramo = (completo: boolean) => (completo ? "bg-verde-light/70" : "bg-surface-high");
  return (
    <span className="relative flex w-11 shrink-0 items-center justify-center" aria-hidden="true">
      {tramoArriba !== null && (
        <span
          className={`absolute left-1/2 top-[-0.25rem] h-[calc(50%+0.25rem)] w-0.5 -translate-x-1/2 rounded-full transition-colors duration-500 ${colorTramo(tramoArriba)}`}
        />
      )}
      {tramoAbajo !== null && (
        <span
          className={`absolute left-1/2 top-1/2 h-[calc(50%+0.25rem)] w-0.5 -translate-x-1/2 rounded-full transition-colors duration-500 ${colorTramo(tramoAbajo)}`}
        />
      )}
      {slug !== null && (
        <span
          // La key cambia al planificar: el nodo se vuelve a montar y hace su "pop".
          key={planificada ? "lleno" : "vacio"}
          className={`relative flex h-11 w-11 items-center justify-center rounded-full ${
            planificada
              ? "nodo-pop glow-verde bg-gradient-to-b from-verde-light to-[#6fb384] text-night shadow-[inset_0_1px_0_rgb(255_255_255_/_45%)]"
              : "border border-surface-high bg-night text-muted"
          }`}
        >
          <IconoCategoria slug={slug} className="h-5 w-5" />
        </span>
      )}
    </span>
  );
}

function FilaComida({
  etiqueta,
  planificada = false,
  ariaLabel,
  onClick,
  children,
}: {
  /** El nombre del momento ("Desayuno"), o null en la segunda receta del mismo momento. */
  etiqueta: string | null;
  planificada?: boolean;
  ariaLabel?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left outline-none transition-colors hover:border-verde/60 focus-visible:ring-2 focus-visible:ring-verde-light ${
        planificada ? "fondo-fila-planificada border-verde/30" : "fondo-fila-vacia border-surface-high"
      }`}
    >
      {etiqueta && (
        <span className={`text-[0.6875rem] font-bold uppercase tracking-[0.08em] ${planificada ? "text-verde-light" : "text-muted"}`}>
          {etiqueta}
        </span>
      )}
      <span className="flex w-full items-center gap-3">{children}</span>
    </button>
  );
}

function ContenidoPlanificado({ comida }: { comida: ComidaAgenda }) {
  return (
    <>
      {comida.receta ? (
        <ImagenReceta src={comida.receta.imagenUrl} alt="" sizes="56px" className="h-14 w-14 shrink-0 rounded-lg" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-surface-high text-muted">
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
              <span key={etiqueta.id} className="rounded-full bg-surface-high px-2 py-0.5 text-[0.6875rem] font-semibold text-body">
                {etiqueta.nombre}
              </span>
            ))}
          </span>
        )}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      <span className="sr-only">Planificada</span>
    </>
  );
}

/**
 * Anillo de avance del día: un segmento por comida, los planificados en
 * verde. Mismo lenguaje que los relojes del entrenamiento, en el verde de
 * Nutrición.
 */
function AnilloDia({ cubiertas, total }: { cubiertas: number; total: number }) {
  const radio = 19;
  const perimetro = 2 * Math.PI * radio;
  const hueco = total > 1 ? 5 : 0;
  const largo = total > 0 ? perimetro / total - hueco : 0;
  return (
    <span className="relative flex h-12 w-12 shrink-0 items-center justify-center" aria-hidden="true">
      <svg viewBox="0 0 48 48" className="absolute inset-0 h-full w-full -rotate-90">
        {Array.from({ length: total }, (_, i) => (
          <circle
            key={i}
            cx="24"
            cy="24"
            r={radio}
            fill="none"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={`${largo} ${perimetro - largo}`}
            strokeDashoffset={-(i * (largo + hueco)) - hueco / 2}
            className={`transition-colors duration-500 ${i < cubiertas ? "stroke-verde-light" : "stroke-surface-high"}`}
            style={i < cubiertas ? { filter: "drop-shadow(0 0 3px rgb(157 220 173 / 55%))" } : undefined}
          />
        ))}
      </svg>
      <span className="font-display text-lg leading-none text-ink">
        {cubiertas}
        <span className="text-muted">/{total}</span>
      </span>
    </span>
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
