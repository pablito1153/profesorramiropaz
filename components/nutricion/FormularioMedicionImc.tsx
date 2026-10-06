"use client";

import { useState, useTransition } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { leerDecimal, normalizarDecimal } from "@/lib/numero";
import type { MedicionImc } from "@/lib/nutricion-imc";
import { registrarMedicionImcAction } from "@/app/nutricion/imc/actions";

const CAMPO =
  "hover-field-verde w-full rounded-md bg-surface px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-verde-light";

/**
 * Sheet para cargar una medición de peso/altura — sirve tanto para "Calcular
 * IMC" (primera vez) como para "Actualizar datos" (después): en ambos casos
 * crea un registro nuevo, nunca pisa el anterior. Precarga la última altura
 * registrada porque suele no cambiar de una medición a otra, pero se puede
 * editar igual.
 */
export function FormularioMedicionImc({
  abierto,
  ultimaMedicion,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  ultimaMedicion: MedicionImc | null;
  onCerrar: () => void;
  onGuardado: (medicion: MedicionImc) => void;
}) {
  const [peso, setPeso] = useState("");
  const [altura, setAltura] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezarGuardado] = useTransition();

  // Se recarga cada vez que se abre (ajuste de estado durante el render, no
  // en un efecto — mismo criterio que `origenPrevio` en CopiarDia.tsx): si
  // el alumno cerró a medio completar y reabre, arranca de nuevo con la
  // altura precargada y no con lo que había tipeado y descartado antes.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) {
      setPeso("");
      setAltura(ultimaMedicion ? String(ultimaMedicion.alturaCm) : "");
      setError(null);
    }
  }

  function enviar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const pesoNum = leerDecimal(peso) ?? Number.NaN;
    const alturaNum = leerDecimal(altura) ?? Number.NaN;

    empezarGuardado(async () => {
      const resultado = await registrarMedicionImcAction(pesoNum, alturaNum);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      onGuardado(resultado.medicion);
      onCerrar();
    });
  }

  return (
    <HojaInferior
      abierto={abierto}
      etiqueta={ultimaMedicion ? "Actualizar tus datos" : "Calcular tu IMC"}
      onCerrar={onCerrar}
    >
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Nutrición</p>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
            {ultimaMedicion ? "Actualizar tus datos" : "Calcular tu IMC"}
          </h2>
          <p className="mt-2 text-sm text-body">
            {ultimaMedicion
              ? "Cargá tu peso actual. Se guarda como una medición nueva, sin borrar el historial anterior."
              : "Registrá tu peso y altura para conocer tu IMC y empezar a llevar un seguimiento."}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          Peso (kg)
          <input
            value={peso}
            onChange={(e) => setPeso(normalizarDecimal(e.target.value))}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Ej. 87"
            required
            className={`${CAMPO} normal-case tracking-normal`}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
          Altura (cm)
          <input
            value={altura}
            onChange={(e) => setAltura(normalizarDecimal(e.target.value))}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Ej. 183"
            required
            className={`${CAMPO} normal-case tracking-normal`}
          />
        </label>

        <button
          type="submit"
          disabled={guardando}
          className="glow-verde mt-1 flex min-h-12 items-center justify-center gap-2 rounded-full bg-verde text-sm font-bold text-ink transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {guardando ? "Guardando…" : ultimaMedicion ? "Guardar medición" : "Calcular IMC"}
        </button>
      </form>
    </HojaInferior>
  );
}
