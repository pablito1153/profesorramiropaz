"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { registrarIngresoExtraAction } from "../actions";
import { hoyArgentina, fechaISO } from "@/lib/fecha";

export function RegistrarIngresoForm() {
  const [concepto, setConcepto] = useState<"antropometria" | "otro">("antropometria");
  const [cantidad, setCantidad] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(fechaISO(hoyArgentina()));
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pending, startTransition] = useTransition();

  function enviar() {
    setError(null);
    setGuardado(false);
    const formData = new FormData();
    formData.set("concepto", concepto);
    formData.set("monto", monto);
    formData.set("fecha", fecha);
    if (concepto === "antropometria") formData.set("cantidad", cantidad);
    else formData.set("descripcion", descripcion);

    startTransition(async () => {
      const res = await registrarIngresoExtraAction(undefined, formData);
      if (res?.ok) {
        setGuardado(true);
        setCantidad("");
        setDescripcion("");
        setMonto("");
      } else {
        setError(res?.error ?? "No se pudo registrar el ingreso.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      {error && (
        <p className="flex items-start gap-1.5 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
      {guardado && !pending && (
        <div className="flex flex-col gap-1.5">
          <p className="flex items-center gap-1.5 text-xs font-bold text-blue-light">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Ingreso registrado.
          </p>
          <Link href="/admin/finanzas" className="text-xs font-bold text-muted underline hover:text-blue-light">
            Ver el resumen actualizado
          </Link>
        </div>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Concepto</span>
        <select
          value={concepto}
          onChange={(e) => setConcepto(e.target.value as "antropometria" | "otro")}
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
        >
          <option value="antropometria">Antropometrías</option>
          <option value="otro">Otro</option>
        </select>
      </label>

      {concepto === "antropometria" ? (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Cantidad realizadas</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            placeholder="Ej: 4"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        </label>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Descripción</span>
          <input
            type="text"
            placeholder="Ej: Venta de suplemento"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Monto total</span>
        <input
          type="number"
          inputMode="numeric"
          min="1"
          placeholder="Ej: 80000"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-muted">Fecha</span>
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
        />
      </label>

      <button
        type="button"
        onClick={enviar}
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Registrar ingreso"}
      </button>
    </div>
  );
}
