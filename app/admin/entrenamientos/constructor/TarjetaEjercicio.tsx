"use client";

import { useState } from "react";
import { CircleHelp, GripVertical, Minus, Plus, Rows3, StickyNote, Trash2 } from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";
import { arregloARepeticiones, formatearRepeticiones, valoresPorSerie } from "@/lib/repeticiones";
import type { EjercicioBorrador } from "./tipos";

/**
 * Tarjeta de un ejercicio ya puesto en la rutina. Arrastra la tarjeta entera
 * (el asa de puntos es sólo señal visual, no un handle); los controles de
 * adentro se excluyen del gesto desde `useArrastre`. La misma tarjeta es la
 * que sigue al cursor mientras se arrastra, con `flotante` puesto.
 */
export function TarjetaEjercicio({
  ejercicio,
  categoria,
  media,
  onCambiar,
  onEliminar,
  onVerDemo,
  onPointerDown,
  flotante = false,
}: {
  ejercicio: EjercicioBorrador;
  categoria?: string | null;
  /** Si tiene al menos un video/foto, se muestra el botón "?" para verlo. */
  media?: MediaEjercicio[];
  onCambiar?: (cambios: Partial<EjercicioBorrador>) => void;
  onEliminar?: () => void;
  onVerDemo?: () => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  flotante?: boolean;
}) {
  const [notaAbierta, setNotaAbierta] = useState(Boolean(ejercicio.observaciones));
  const [seriesAbierta, setSeriesAbierta] = useState(false);

  return (
    <div
      onPointerDown={onPointerDown}
      className={`flex flex-col gap-1.5 rounded-md bg-surface-high px-2.5 py-2 ${
        flotante ? "shadow-2xl shadow-night/60 ring-2 ring-blue-light/60" : "cursor-grab active:cursor-grabbing"
      }`}
    >
      <div className="flex items-center gap-2">
        <GripVertical className="h-4 w-4 shrink-0 text-muted/60" />

        <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{ejercicio.nombre}</span>

        {!flotante && media && media.length > 0 && onVerDemo && (
          <button
            type="button"
            onClick={onVerDemo}
            aria-label={`Ver demostración de ${ejercicio.nombre}`}
            className="shrink-0 text-muted transition-colors hover:text-blue-light"
          >
            <CircleHelp className="h-4 w-4" />
          </button>
        )}

        {flotante ? (
          <span className="shrink-0 rounded-md bg-surface px-2 py-1 text-xs text-ink">
            {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones)}
          </span>
        ) : (
          <BadgeRepeticiones
            nombreEjercicio={ejercicio.nombre}
            series={ejercicio.series}
            repeticiones={ejercicio.repeticiones}
            abierto={seriesAbierta}
            onToggle={() => setSeriesAbierta((v) => !v)}
          />
        )}

        {categoria && (
          <span className="hidden shrink-0 rounded-full bg-surface px-2 py-1 text-[0.65rem] font-bold text-muted sm:inline">
            {categoria}
          </span>
        )}

        {!flotante && (
          <>
            <button
              type="button"
              onClick={() => setNotaAbierta((v) => !v)}
              aria-label={`Nota de ${ejercicio.nombre}`}
              aria-pressed={notaAbierta}
              className={`shrink-0 transition-colors hover:text-blue-light ${
                ejercicio.observaciones ? "text-blue-light" : "text-muted"
              }`}
            >
              <StickyNote className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onEliminar}
              aria-label={`Quitar ${ejercicio.nombre}`}
              className="shrink-0 text-muted transition-colors hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {!flotante && seriesAbierta && (
        <PanelRepeticiones
          nombreEjercicio={ejercicio.nombre}
          series={ejercicio.series}
          repeticiones={ejercicio.repeticiones}
          onCambiar={(series, repeticiones) => onCambiar?.({ series, repeticiones })}
        />
      )}

      {!flotante && notaAbierta && (
        <input
          type="text"
          value={ejercicio.observaciones ?? ""}
          onChange={(e) => onCambiar?.({ observaciones: e.target.value || null })}
          placeholder="Observaciones (ej: bajar lento)"
          className="hover-field ml-6 rounded-md bg-surface px-2.5 py-1.5 text-xs italic text-blue-light outline-none placeholder:not-italic placeholder:text-muted focus:ring-2 focus:ring-blue-light"
        />
      )}
      {flotante && ejercicio.observaciones && (
        <p className="ml-6 truncate text-xs italic text-blue-light">{ejercicio.observaciones}</p>
      )}
    </div>
  );
}

/**
 * Badge colapsado con el resumen ("4×10" o "8-8-6-4"), vive en la fila de
 * cabecera de la tarjeta. Al tocarlo abre `PanelRepeticiones` — pero ese
 * panel se renderiza como hermano de la fila de cabecera, no adentro (mismo
 * lugar donde aparece el input de observaciones cuando `notaAbierta` está
 * activo), para que pueda ocupar todo el ancho de la tarjeta. El estado
 * `abierto` vive en `TarjetaEjercicio` junto a `notaAbierta` para que ambas
 * piezas se mantengan coordinadas.
 */
function BadgeRepeticiones({
  nombreEjercicio,
  series,
  repeticiones,
  abierto,
  onToggle,
}: {
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  abierto: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={abierto}
      aria-label={`Editar series y repeticiones de ${nombreEjercicio}`}
      className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors ${
        abierto ? "bg-blue-light/20 text-blue-light" : "bg-surface text-ink hover:text-blue-light"
      }`}
    >
      {formatearRepeticiones(series, repeticiones)}
      <Rows3 className="h-3 w-3" />
    </button>
  );
}

/**
 * Cajita numérica por serie, una vez que `BadgeRepeticiones` se tocó. Se
 * renderiza a todo el ancho de la tarjeta (hermano de la fila de cabecera,
 * no adentro) para que `overflow-x-auto` tenga espacio real donde scrollear
 * si hay más series de las que entran. Cada cajita es un entero simple:
 * nunca hace falta escribir un guion a mano (antes era el único punto de
 * entrada del formato variable, y en el teclado numérico de un celular no
 * hay tecla de guion).
 */
function PanelRepeticiones({
  nombreEjercicio,
  series,
  repeticiones,
  onCambiar,
}: {
  nombreEjercicio: string;
  series: number;
  repeticiones: string;
  onCambiar: (series: number, repeticiones: string) => void;
}) {
  const valores = valoresPorSerie(series, repeticiones);

  function cambiarValor(indice: number, nuevoValor: number) {
    const siguientes = valores.map((v, i) => (i === indice ? nuevoValor : v));
    onCambiar(siguientes.length, arregloARepeticiones(siguientes));
  }

  function agregarSerie() {
    const siguientes = [...valores, valores[valores.length - 1] ?? 10];
    onCambiar(siguientes.length, arregloARepeticiones(siguientes));
  }

  function quitarSerie() {
    if (valores.length <= 1) return;
    const siguientes = valores.slice(0, -1);
    onCambiar(siguientes.length, arregloARepeticiones(siguientes));
  }

  return (
    <div className="scroll-blue flex w-full items-center gap-1 overflow-x-auto rounded-md bg-surface p-1.5">
      {valores.map((valor, indice) => (
        <input
          key={indice}
          type="number"
          inputMode="numeric"
          min="1"
          value={valor}
          aria-label={`Serie ${indice + 1} de ${nombreEjercicio}`}
          onChange={(e) => {
            const n = Number(e.target.value);
            cambiarValor(indice, Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
          }}
          className="hover-field w-11 shrink-0 rounded-md bg-surface-high px-1 py-1 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
        />
      ))}
      <button
        type="button"
        onClick={quitarSerie}
        disabled={valores.length <= 1}
        aria-label="Quitar última serie"
        className="shrink-0 rounded-md p-1 text-muted transition-colors hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={agregarSerie}
        aria-label="Agregar serie"
        className="shrink-0 rounded-md p-1 text-muted transition-colors hover:text-blue-light"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
