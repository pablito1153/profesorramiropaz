"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2, Pencil, Trash2 } from "lucide-react";
import type { IngresoExtra } from "@/lib/finanzas";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import { actualizarIngresoExtraAction, eliminarIngresoExtraAction } from "../actions";
import { CamposIngreso, valoresAFormData, type ValoresIngreso } from "../CamposIngreso";

function titulo(ingreso: IngresoExtra): string {
  if (ingreso.concepto === "antropometria") {
    return `${ingreso.cantidad} ${ingreso.cantidad === 1 ? "antropometría" : "antropometrías"}`;
  }
  return ingreso.descripcion ?? "Otro ingreso";
}

function FilaIngreso({ ingreso, confirm }: { ingreso: IngresoExtra; confirm: ReturnType<typeof useConfirm>["confirm"] }) {
  const [editando, setEditando] = useState(false);
  const [valores, setValores] = useState<ValoresIngreso>({
    concepto: ingreso.concepto,
    cantidad: ingreso.cantidad === null ? "" : String(ingreso.cantidad),
    descripcion: ingreso.descripcion ?? "",
    monto: String(ingreso.monto),
    fecha: ingreso.fecha,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await actualizarIngresoExtraAction(ingreso.id, valoresAFormData(valores));
      if (res?.ok) setEditando(false);
      else setError(res?.error ?? "No se pudo guardar el ingreso.");
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar ingreso?",
      description: `Se borra "${titulo(ingreso)}" por ${formatearPesos(ingreso.monto)} del ${fechaCorta(ingreso.fecha)}. No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await eliminarIngresoExtraAction(ingreso.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo eliminar el ingreso.");
    });
  }

  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-sm font-bold text-ink">{titulo(ingreso)}</span>
          <span className="text-xs text-muted">
            {ingreso.concepto === "antropometria" ? "Antropometrías" : "Otro"} · {fechaCorta(ingreso.fecha)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-2 text-sm font-bold text-ink">{formatearPesos(ingreso.monto)}</span>
          {pending && !editando && <Loader2 className="h-4 w-4 animate-spin text-muted" />}
          <button
            type="button"
            onClick={() => setEditando((v) => !v)}
            disabled={pending}
            aria-label={`Editar ingreso: ${titulo(ingreso)}`}
            aria-expanded={editando}
            className="p-1.5 text-muted transition-colors hover:text-blue-light disabled:opacity-50"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ingreso: ${titulo(ingreso)}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editando && (
        <div className="flex flex-col gap-3 rounded-md bg-surface-high/40 p-3">
          <CamposIngreso valores={valores} onChange={setValores} />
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

export function IngresosPanel({ ingresos }: { ingresos: IngresoExtra[] }) {
  const { confirm, dialog } = useConfirm();

  if (ingresos.length === 0) {
    return <p className="rounded-lg bg-surface p-4 text-sm text-muted">No hay ingresos extra cargados este mes.</p>;
  }

  const total = ingresos.reduce((acc, i) => acc + i.monto, 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {ingresos.length} {ingresos.length === 1 ? "ingreso" : "ingresos"} ·{" "}
        <strong className="text-ink">{formatearPesos(total)}</strong>
      </p>
      <ul className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
        {ingresos.map((i) => (
          <FilaIngreso
            key={`${i.id}-${i.monto}-${i.fecha}-${i.concepto}-${i.cantidad}-${i.descripcion}`}
            ingreso={i}
            confirm={confirm}
          />
        ))}
      </ul>
      {dialog}
    </div>
  );
}
