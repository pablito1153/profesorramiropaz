"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { registrarIngresoExtraAction } from "../actions";
import { CamposIngreso, valoresAFormData, type ValoresIngreso } from "../CamposIngreso";
import { hoyArgentina, fechaISO } from "@/lib/fecha";

export function RegistrarIngresoForm() {
  const [valores, setValores] = useState<ValoresIngreso>({
    concepto: "antropometria",
    cantidad: "",
    descripcion: "",
    monto: "",
    fecha: fechaISO(hoyArgentina()),
  });
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pending, startTransition] = useTransition();

  function enviar() {
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      const res = await registrarIngresoExtraAction(undefined, valoresAFormData(valores));
      if (res?.ok) {
        setGuardado(true);
        setValores((v) => ({ ...v, cantidad: "", descripcion: "", monto: "" }));
      } else {
        setError(res?.error ?? "No se pudo registrar el ingreso.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-danger">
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
          <Link
            href={`/admin/finanzas/ingresos?mes=${valores.fecha.slice(0, 7)}`}
            className="text-xs font-bold text-muted underline hover:text-blue-light"
          >
            Ver los ingresos del mes
          </Link>
        </div>
      )}

      <CamposIngreso valores={valores} onChange={setValores} />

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
