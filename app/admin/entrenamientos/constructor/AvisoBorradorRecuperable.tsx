"use client";

import { AlertTriangle, FileClock } from "lucide-react";

function formatearFecha(ms: number): string {
  return new Date(ms).toLocaleString("es-AR", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Se muestra al abrir un editor que tiene un borrador local sin sincronizar.
 * Nunca pisa nada solo: hasta que el admin elige, el editor queda como vino de
 * la base y la copia local no se toca.
 */
export function AvisoBorradorRecuperable({
  guardadoEn,
  conflicto,
  onRecuperar,
  onDescartar,
}: {
  guardadoEn: number;
  /** Lo guardado en la base cambió desde que se hizo el borrador. */
  conflicto: boolean;
  onRecuperar: () => void;
  onDescartar: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label="Borrador sin guardar"
      className="flex flex-col gap-3 rounded-lg border border-blue-light/40 bg-blue-light/5 p-4"
    >
      <div className="flex items-start gap-3">
        <FileClock className="mt-0.5 h-5 w-5 shrink-0 text-blue-light" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-bold text-ink">Encontramos una planificación sin guardar</p>
          <p className="text-sm text-body">Tenés cambios realizados anteriormente que todavía no se guardaron.</p>
          <p className="text-xs text-muted">Última modificación: {formatearFecha(guardadoEn)}</p>
        </div>
      </div>

      {conflicto && (
        <p className="flex items-start gap-2 rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Lo guardado en el servidor cambió desde que hiciste este borrador (otra persona o dispositivo lo modificó). Si lo
          recuperás y guardás, vas a reemplazar esos cambios.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onRecuperar}
          className="rounded-full bg-blue px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink"
        >
          Recuperar borrador
        </button>
        <button
          type="button"
          onClick={onDescartar}
          className="rounded-full border border-surface-high px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-danger hover:text-danger"
        >
          Descartar borrador
        </button>
      </div>
    </div>
  );
}
