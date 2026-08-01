"use client";

import { AlertCircle, Check, Loader2, RotateCcw } from "lucide-react";

/**
 * Estado de guardado de un editor de bloques: avisa si hay cambios pendientes
 * y ofrece descartarlos o confirmarlos. El submit viaja por `form={formId}` en
 * vez de un handler, así el editor que la use guarda con un `<form action>` y
 * `useActionState` como el resto del panel.
 */
export function BarraGuardado({
  hayCambios,
  guardando,
  error,
  onDescartar,
  formId,
}: {
  hayCambios: boolean;
  guardando: boolean;
  error: string | null;
  onDescartar: () => void;
  formId: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors ${
        hayCambios ? "border-amber-500/40 bg-amber-500/5" : "border-surface-high bg-surface"
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {hayCambios ? (
          <span className="flex items-center gap-2 text-sm font-bold text-amber-500">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Cambios sin guardar
          </span>
        ) : (
          <span className="text-sm font-bold text-muted">Sin cambios pendientes</span>
        )}
        {error && (
          <span className="flex items-center gap-1.5 text-xs font-bold text-danger">
            <AlertCircle className="h-3.5 w-3.5" />
            {error}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onDescartar}
          disabled={!hayCambios || guardando}
          className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-danger hover:text-danger disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Descartar
        </button>
        <button
          type="submit"
          form={formId}
          disabled={!hayCambios || guardando}
          className="flex items-center gap-2 rounded-full bg-blue px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink transition-opacity disabled:opacity-40"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Confirmar cambios
        </button>
      </div>
    </div>
  );
}
