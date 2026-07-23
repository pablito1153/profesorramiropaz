"use client";

import { useState } from "react";
import { CircleHelp, GripVertical, StickyNote, Trash2 } from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";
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
            {ejercicio.series}×{ejercicio.repeticiones}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 text-xs">
            <CampoNumero
              etiqueta={`Series de ${ejercicio.nombre}`}
              valor={ejercicio.series}
              onCambiar={(v) => onCambiar?.({ series: v })}
            />
            <span className="text-muted">×</span>
            <CampoNumero
              etiqueta={`Repeticiones de ${ejercicio.nombre}`}
              valor={ejercicio.repeticiones}
              onCambiar={(v) => onCambiar?.({ repeticiones: v })}
            />
          </span>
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

function CampoNumero({
  etiqueta,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  valor: number;
  onCambiar: (valor: number) => void;
}) {
  return (
    <input
      type="number"
      min="1"
      value={valor}
      aria-label={etiqueta}
      onChange={(e) => {
        const n = Number(e.target.value);
        onCambiar(Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
      }}
      className="hover-field w-11 rounded-md bg-surface px-1.5 py-1 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
    />
  );
}
