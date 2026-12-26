"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, Copy, ImageOff, MoreVertical, Plus, Utensils } from "lucide-react";
import type { CategoriaNutricion } from "@/lib/nutricion";
import { esComidaLibre, nombreDeComida } from "@/lib/comida-libre";
import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import { diaLargo } from "@/lib/fecha";
import { colorDelMomento, mezclarColores, tramosCompletos } from "@/lib/linea-dia";
import { ImagenReceta } from "@/components/nutricion/ImagenReceta";
import { IconoCategoria } from "./IconoCategoria";

/** "4 de 5 comidas planificadas": cuenta momentos del día cubiertos, no recetas (dos en el desayuno siguen siendo un desayuno). */
export function textoCobertura(cubiertas: number, total: number): string {
  return `${cubiertas} de ${total} ${total === 1 ? "comida planificada" : "comidas planificadas"}`;
}

/**
 * Detalle del día elegido en la vista Semana, como una línea del día: cada
 * momento (desayuno → cena) es un nodo con su ícono y su color, que siguen la
 * hora del día (ver `colorDelMomento`), unido al siguiente por un tramo en
 * degradé entre los dos colores. El nodo se llena cuando la comida está
 * planificada, y el tramo entre dos comidas planificadas se enciende del todo,
 * así el día se ve "armarse".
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
  const colores = filas.map((f) => colorDelMomento(f.categoria.slug));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="font-display text-3xl uppercase leading-none text-ink">
          {diaLargo(fecha)}
          <span className="sr-only"> · {textoCobertura(cubiertas, categorias.length)}</span>
        </h2>
        {onCopiar && <MenuDia onCopiar={onCopiar} />}
      </div>

      <ol className="flex flex-col gap-2">
        {filas.map((fila, i) => {
          const comida = fila.comida;
          return (
            <li key={comida?.id ?? fila.categoria.id} className="flex items-stretch gap-3">
              <Riel
                slug={fila.primera ? fila.categoria.slug : null}
                color={colores[i]}
                planificada={comida !== null}
                tramoArriba={i > 0 ? { completo: tramos[i - 1], desde: mezclarColores(colores[i - 1], colores[i]) } : null}
                tramoAbajo={i < filas.length - 1 ? { completo: tramos[i], hasta: mezclarColores(colores[i], colores[i + 1]) } : null}
              />
              {comida ? (
                <FilaComida
                  planificada
                  color={colores[i]}
                  etiqueta={fila.primera ? fila.categoria.nombre : null}
                  onClick={() => onAbrirComida(fila.categoria, comida)}
                  accion={<ChevronRight className="h-4 w-4 text-muted" aria-hidden="true" />}
                >
                  <ContenidoPlanificado comida={comida} />
                </FilaComida>
              ) : (
                <FilaComida
                  color={colores[i]}
                  etiqueta={fila.categoria.nombre}
                  ariaLabel={`Agregar ${fila.categoria.nombre.toLowerCase()}`}
                  onClick={() => onAgregar(fila.categoria)}
                  accion={
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-full border"
                      style={{ borderColor: `${colores[i]}66`, color: colores[i] }}
                    >
                      <Plus className="h-4 w-4" />
                    </span>
                  }
                >
                  <span className="flex-1 text-sm font-bold text-body">Agregar {fila.categoria.nombre.toLowerCase()}</span>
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
 * distintas; las dos mitades se encuentran en el color intermedio, y el tramo
 * entero queda como un degradé entre las dos comidas que une.
 */
function Riel({
  slug,
  color,
  planificada,
  tramoArriba,
  tramoAbajo,
}: {
  slug: string | null;
  color: string;
  planificada: boolean;
  /** null = no hay tramo (primera o última fila). `completo` = las dos comidas que une están planificadas. */
  tramoArriba: { completo: boolean; desde: string } | null;
  tramoAbajo: { completo: boolean; hasta: string } | null;
}) {
  const medioTramo = "absolute left-1/2 w-[3px] -translate-x-1/2 rounded-full transition-opacity duration-500";
  return (
    <span className="relative flex w-11 shrink-0 items-center justify-center" aria-hidden="true">
      {tramoArriba && (
        <span
          className={`${medioTramo} top-[-0.25rem] h-[calc(50%+0.25rem)]`}
          style={{ background: `linear-gradient(to bottom, ${tramoArriba.desde}, ${color})`, opacity: tramoArriba.completo ? 0.9 : 0.25 }}
        />
      )}
      {tramoAbajo && (
        <span
          className={`${medioTramo} top-1/2 h-[calc(50%+0.25rem)]`}
          style={{ background: `linear-gradient(to bottom, ${color}, ${tramoAbajo.hasta})`, opacity: tramoAbajo.completo ? 0.9 : 0.25 }}
        />
      )}
      {slug !== null && (
        <span
          // La key cambia al planificar: el nodo se vuelve a montar y hace su "pop".
          key={planificada ? "lleno" : "vacio"}
          className={`relative flex h-11 w-11 items-center justify-center rounded-full ${planificada ? "nodo-pop text-night" : "bg-night"}`}
          style={
            planificada
              ? {
                  background: `linear-gradient(to bottom, ${color}, color-mix(in srgb, ${color} 70%, #0b1320))`,
                  boxShadow: `0 8px 22px -8px ${color}aa, inset 0 1px 0 rgb(255 255 255 / 45%)`,
                }
              : { border: `1.5px solid ${color}73`, color }
          }
        >
          <IconoCategoria slug={slug} className="h-5 w-5" />
        </span>
      )}
    </span>
  );
}

function FilaComida({
  etiqueta,
  color,
  planificada = false,
  ariaLabel,
  onClick,
  accion,
  children,
}: {
  /** El nombre del momento ("Desayuno"), o null en la segunda receta del mismo momento. */
  etiqueta: string | null;
  /** Color del momento (ver `colorDelMomento`), para la etiqueta. */
  color: string;
  planificada?: boolean;
  ariaLabel?: string;
  onClick: () => void;
  /** Lo de la derecha (el "+" o la flecha): va centrado en vertical en toda la tarjeta, no sólo en la línea de abajo de la etiqueta. */
  accion: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-2.5 text-left outline-none transition-colors hover:border-verde/60 focus-visible:ring-2 focus-visible:ring-verde-light ${
        planificada ? "fondo-fila-planificada border-verde/30" : "fondo-fila-vacia border-surface-high"
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        {etiqueta && (
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em]" style={{ color, opacity: planificada ? 1 : 0.75 }}>
            {etiqueta}
          </span>
        )}
        <span className="flex w-full items-center gap-3">{children}</span>
      </span>
      <span className="flex shrink-0 items-center justify-center">{accion}</span>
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
          {esComidaLibre(comida) ? <Utensils className="h-5 w-5 text-verde-light" /> : <ImageOff className="h-5 w-5" />}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="line-clamp-2 break-words text-sm font-semibold leading-snug text-ink">
          {nombreDeComida(comida)}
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
      <span className="sr-only">Planificada</span>
    </>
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
