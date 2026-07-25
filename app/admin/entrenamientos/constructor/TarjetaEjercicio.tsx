"use client";

import { useState } from "react";
import { CircleHelp, GripVertical, StickyNote, Trash2 } from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";
import { formatearRepeticiones, sanearRepeticiones } from "@/lib/repeticiones";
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
            {formatearRepeticiones(ejercicio.series, ejercicio.repeticiones)}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1 text-xs">
            <CampoNumero
              etiqueta={`Series de ${ejercicio.nombre}`}
              valor={ejercicio.series}
              disabled={ejercicio.repeticiones.includes("-")}
              onCambiar={(v) => onCambiar?.({ series: v })}
            />
            <span className="text-muted">×</span>
            <CampoRepeticiones
              etiqueta={`Repeticiones de ${ejercicio.nombre}`}
              valor={ejercicio.repeticiones}
              onCambiar={(valor, series) => onCambiar?.(series ? { repeticiones: valor, series } : { repeticiones: valor })}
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
  disabled,
  onCambiar,
}: {
  etiqueta: string;
  valor: number;
  disabled?: boolean;
  onCambiar: (valor: number) => void;
}) {
  return (
    <input
      type="number"
      min="1"
      value={valor}
      aria-label={etiqueta}
      disabled={disabled}
      title={disabled ? "Se calcula solo por la cantidad de repeticiones cargadas" : undefined}
      onChange={(e) => {
        const n = Number(e.target.value);
        onCambiar(Number.isFinite(n) && n > 0 ? Math.floor(n) : 1);
      }}
      className="hover-field w-11 rounded-md bg-surface px-1.5 py-1 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

/**
 * "10" aplica igual a todas las series; "8-8-6-4" da un valor por serie, y
 * ahí la cantidad de series pasa a calcularse sola (se lo avisa al padre
 * devolviendo también `series` en el segundo argumento del callback).
 */
function CampoRepeticiones({
  etiqueta,
  valor,
  onCambiar,
}: {
  etiqueta: string;
  valor: string;
  onCambiar: (valor: string, series?: number) => void;
}) {
  return (
    <input
      type="text"
      inputMode="numeric"
      value={valor}
      aria-label={etiqueta}
      placeholder="10 u 8-8-6-4"
      title="Un número para todas las series (10), o uno por serie separado por guiones (8-8-6-4)"
      onChange={(e) => {
        const limpio = sanearRepeticiones(e.target.value);
        const partes = limpio.split("-").filter(Boolean);
        onCambiar(limpio, partes.length > 1 ? partes.length : undefined);
      }}
      className="hover-field w-20 rounded-md bg-surface px-1.5 py-1 text-center text-ink outline-none focus:ring-2 focus:ring-blue-light"
    />
  );
}
