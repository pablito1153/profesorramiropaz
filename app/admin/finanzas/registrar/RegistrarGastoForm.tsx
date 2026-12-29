"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { registrarGastoAction } from "../actions";
import { CamposGasto, valoresGastoAFormData, type ValoresGasto } from "../CamposGasto";
import { hoyArgentina, fechaISO } from "@/lib/fecha";
import type { CategoriaPropia } from "@/lib/finanzas-gastos";

export function RegistrarGastoForm({ propias }: { propias: CategoriaPropia[] }) {
  const [valores, setValores] = useState<ValoresGasto>({
    categoria: "alquiler",
    nota: "",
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
      const res = await registrarGastoAction(undefined, valoresGastoAFormData(valores));
      if (res?.ok) {
        setGuardado(true);
        // Queda lista para cargar otro: se limpia lo que cambia de un gasto a otro.
        setValores((v) => ({ ...v, nota: "", monto: "" }));
      } else {
        setError(res?.error ?? "No se pudo registrar el gasto.");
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
            Gasto registrado.
          </p>
          <Link
            href={`/admin/finanzas/gastos?mes=${valores.fecha.slice(0, 7)}`}
            className="text-xs font-bold text-muted underline hover:text-blue-light"
          >
            Ver los gastos del mes
          </Link>
        </div>
      )}

      <CamposGasto valores={valores} onChange={setValores} propias={propias} />

      <button
        type="button"
        onClick={enviar}
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Registrar gasto"}
      </button>
    </div>
  );
}
