"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import type { FilaPago } from "@/lib/finanzas";
import { fechaCorta } from "@/lib/fecha";
import { cambiarEstadoPagoAction } from "../actions";

function formatearPesos(n: number | null): string {
  return n === null ? "—" : `$${n.toLocaleString("es-AR")}`;
}

export function PagosPanel({ filasIniciales }: { filasIniciales: FilaPago[] }) {
  const [filas, setFilas] = useState(filasIniciales);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function alternar(fila: FilaPago) {
    const nuevoEstado = fila.estadoPago === "pagado" ? "pendiente" : "pagado";
    setPendingId(fila.alumnoId);
    startTransition(async () => {
      const res = await cambiarEstadoPagoAction(fila.alumnoId, fila.periodoInicio, nuevoEstado);
      setPendingId(null);
      if (res?.ok) {
        setFilas((prev) => prev.map((f) => (f.alumnoId === fila.alumnoId ? { ...f, estadoPago: nuevoEstado } : f)));
      }
    });
  }

  if (filas.length === 0) {
    return <p className="text-sm text-muted">Ningún alumno regular con período en este mes.</p>;
  }

  return (
    <div className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
      {filas.map((fila) => (
        <div key={fila.alumnoId} className="flex items-center justify-between gap-3 p-4">
          <div className="flex flex-col">
            <span className="text-sm font-bold text-ink">{fila.nombre}</span>
            <span className="text-xs text-muted">Desde el {fechaCorta(fila.periodoInicio)}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-body">{formatearPesos(fila.monto)}</span>
            <button
              type="button"
              onClick={() => alternar(fila)}
              disabled={pendingId === fila.alumnoId}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-50 ${
                fila.estadoPago === "pagado"
                  ? "bg-blue text-ink"
                  : "border border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
              }`}
            >
              {pendingId === fila.alumnoId && <Loader2 className="h-3 w-3 animate-spin" />}
              {fila.estadoPago === "pagado" ? "Pagado" : "Pendiente"}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
