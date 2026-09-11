"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { FilaPago } from "@/lib/finanzas";
import { fechaCorta } from "@/lib/fecha";
import { cambiarEstadoPagoAction, actualizarMontoMensualidadAction } from "../actions";

export function PagosPanel({ filasIniciales }: { filasIniciales: FilaPago[] }) {
  const [filas, setFilas] = useState(filasIniciales);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [montoPendienteId, setMontoPendienteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function alternar(fila: FilaPago) {
    const nuevoEstado = fila.estadoPago === "pagado" ? "pendiente" : "pagado";
    setError(null);
    setPendingId(fila.alumnoId);
    startTransition(async () => {
      const res = await cambiarEstadoPagoAction(fila.alumnoId, fila.periodoInicio, nuevoEstado);
      setPendingId(null);
      if (res?.ok) {
        setFilas((prev) => prev.map((f) => (f.alumnoId === fila.alumnoId ? { ...f, estadoPago: nuevoEstado } : f)));
      } else {
        setError(res?.error ?? "No se pudo cambiar el estado de pago.");
      }
    });
  }

  function guardarMonto(fila: FilaPago, input: HTMLInputElement) {
    const texto = input.value.trim();
    const nuevoMonto = texto === "" ? null : Number(texto);

    // Texto no numérico ("abc") o con decimales ("10.5") da NaN o un número no
    // entero: no hay nada válido que mandarle al servidor, así que se repone
    // el último valor confirmado (mismo patrón que InputNumeroSerie.tsx) en
    // vez de dejar el texto inválido pegado en pantalla sin feedback.
    if (nuevoMonto !== null && !Number.isInteger(nuevoMonto)) {
      input.value = fila.monto === null ? "" : String(fila.monto);
      return;
    }

    if (nuevoMonto === fila.monto) return;

    setError(null);
    setMontoPendienteId(fila.alumnoId);
    startTransition(async () => {
      const res = await actualizarMontoMensualidadAction(fila.alumnoId, fila.periodoInicio, nuevoMonto);
      setMontoPendienteId(null);
      if (res?.ok) {
        setFilas((prev) => prev.map((f) => (f.alumnoId === fila.alumnoId ? { ...f, monto: nuevoMonto } : f)));
      } else {
        setError(res?.error ?? "No se pudo guardar el monto.");
      }
    });
  }

  if (filas.length === 0) {
    return <p className="text-sm text-muted">Ningún alumno regular con período en este mes.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p className="flex items-start gap-1.5 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
      <div className="flex flex-col divide-y divide-surface-high rounded-lg bg-surface">
        <div className="hidden px-4 pt-3 text-xs font-bold uppercase tracking-wide text-muted lg:grid lg:grid-cols-[1fr_9rem_9rem_9rem]">
          <span>Alumno</span>
          <span>Desde</span>
          <span>Monto</span>
          <span>Estado</span>
        </div>
        {filas.map((fila) => (
          <div
            key={fila.alumnoId}
            className="flex items-center justify-between gap-3 p-4 lg:grid lg:grid-cols-[1fr_9rem_9rem_9rem] lg:items-center lg:gap-4"
          >
            <div className="flex flex-col">
              <span className="text-sm font-bold text-ink">{fila.nombre}</span>
              <span className="text-xs text-muted lg:hidden">Desde el {fechaCorta(fila.periodoInicio)}</span>
            </div>
            <span className="hidden text-sm text-body lg:block">{fechaCorta(fila.periodoInicio)}</span>
            <div className="flex items-center gap-3 lg:contents">
              <div className="flex items-center gap-1">
                <span className="text-sm text-muted">$</span>
                <input
                  key={fila.monto}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder="—"
                  defaultValue={fila.monto ?? ""}
                  disabled={montoPendienteId === fila.alumnoId}
                  onBlur={(e) => guardarMonto(fila, e.target)}
                  className="hover-field w-24 rounded-md bg-surface-high px-2 py-1 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:opacity-50"
                />
                {montoPendienteId === fila.alumnoId && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />}
              </div>
              <button
                type="button"
                onClick={() => alternar(fila)}
                disabled={pendingId === fila.alumnoId}
                className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-50 lg:w-fit ${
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
    </div>
  );
}
