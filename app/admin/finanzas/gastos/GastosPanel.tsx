"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2, Pencil, Trash2 } from "lucide-react";
import { etiquetaCategoriaGasto } from "@/lib/finanzas-gastos";
import type { Gasto } from "@/lib/finanzas";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import { actualizarGastoAction, eliminarGastoAction } from "../actions";
import { CamposGasto, valoresGastoAFormData, type ValoresGasto } from "../CamposGasto";

/** Lo que se lee primero de un gasto: la nota si la tiene, si no la categoría. */
function titulo(gasto: Gasto): string {
  return gasto.nota ?? etiquetaCategoriaGasto(gasto.categoria);
}

function FilaGasto({ gasto, confirm }: { gasto: Gasto; confirm: ReturnType<typeof useConfirm>["confirm"] }) {
  const [editando, setEditando] = useState(false);
  const [valores, setValores] = useState<ValoresGasto>({
    categoria: gasto.categoria,
    nota: gasto.nota ?? "",
    monto: String(gasto.monto),
    fecha: gasto.fecha,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await actualizarGastoAction(gasto.id, valoresGastoAFormData(valores));
      if (res?.ok) setEditando(false);
      else setError(res?.error ?? "No se pudo guardar el gasto.");
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar gasto?",
      description: `Se borra "${titulo(gasto)}" por ${formatearPesos(gasto.monto)} del ${fechaCorta(gasto.fecha)}. No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await eliminarGastoAction(gasto.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo eliminar el gasto.");
    });
  }

  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-bold text-ink">{titulo(gasto)}</span>
          <span className="text-xs text-muted">
            {gasto.nota ? `${etiquetaCategoriaGasto(gasto.categoria)} · ` : ""}
            {fechaCorta(gasto.fecha)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-2 text-sm font-bold text-ink">{formatearPesos(gasto.monto)}</span>
          {pending && !editando && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
          <button
            type="button"
            onClick={() => setEditando((v) => !v)}
            disabled={pending}
            aria-label={`Editar gasto: ${titulo(gasto)}`}
            aria-expanded={editando}
            className="p-1.5 text-muted transition-colors hover:text-blue-light disabled:opacity-50"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar gasto: ${titulo(gasto)}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editando && (
        <div className="flex flex-col gap-3 rounded-md bg-surface-high/40 p-3">
          <CamposGasto valores={valores} onChange={setValores} />
          <button
            type="button"
            onClick={guardar}
            disabled={pending}
            className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar cambios"}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </li>
  );
}

export function GastosPanel({ gastos }: { gastos: Gasto[] }) {
  const { confirm, dialog } = useConfirm();

  if (gastos.length === 0) {
    return <p className="rounded-lg bg-surface p-4 text-sm text-muted">Todavía no registraste gastos este mes.</p>;
  }

  const total = gastos.reduce((acc, g) => acc + g.monto, 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {gastos.length} {gastos.length === 1 ? "gasto" : "gastos"} · <strong className="text-ink">{formatearPesos(total)}</strong>
      </p>
      <ul className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
        {gastos.map((g) => (
          // La clave incluye los datos editables: al guardar, la fila se rearma con lo nuevo.
          <FilaGasto key={`${g.id}-${g.monto}-${g.fecha}-${g.categoria}-${g.nota}`} gasto={g} confirm={confirm} />
        ))}
      </ul>
      {dialog}
    </div>
  );
}
