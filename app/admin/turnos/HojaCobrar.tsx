"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { diaLargo } from "@/lib/fecha";
import type { Turno } from "@/lib/turnos";
import type { MontoInicial } from "@/lib/agenda-antropometria";
import { montoInicialCobroAction } from "./actions";
import { BOTON_PRIMARIO, CAMPO, pesos, TituloHoja } from "./piezas";

/**
 * Registrar lo que se cobró por un turno. Queda como un ingreso de
 * "Antropometrías" en Finanzas (cantidad 1, fecha del turno), así no hace
 * falta cargar el total del día a mano.
 */
export function HojaCobrar({
  turno,
  onCerrar,
  onCobrar,
}: {
  turno: Turno | null;
  onCerrar: () => void;
  onCobrar: (monto: string) => Promise<boolean>;
}) {
  return (
    <HojaInferior abierto={turno !== null} etiqueta="Cobrar turno" onCerrar={onCerrar}>
      {turno && <Contenido turno={turno} onCobrar={onCobrar} />}
    </HojaInferior>
  );
}

function Contenido({ turno, onCobrar }: { turno: Turno; onCobrar: (monto: string) => Promise<boolean> }) {
  const [monto, setMonto] = useState<string | null>(null);
  const [inicial, setInicial] = useState<MontoInicial | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    montoInicialCobroAction(turno.id)
      .then((r) => {
        setInicial(r);
        setMonto((actual) => actual ?? (r ? String(r.monto) : ""));
      })
      .catch(() => setMonto((actual) => actual ?? ""));
  }, [turno.id]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!monto) return;
    setGuardando(true);
    await onCobrar(monto);
    setGuardando(false);
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-5">
      <TituloHoja
        titulo={`Cobrar a ${turno.cliente?.nombre ?? ""}`}
        detalle={`${diaLargo(turno.fecha)} · ${turno.hora} hs. Queda en Finanzas como antropometría.`}
      />
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-muted">Monto cobrado</span>
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold text-muted">$</span>
          <input
            value={monto ?? ""}
            onChange={(e) => setMonto(e.target.value)}
            disabled={monto === null}
            inputMode="numeric"
            autoFocus
            placeholder={monto === null ? "Cargando…" : "70000"}
            className={`${CAMPO} pl-8 text-lg font-bold tabular-nums`}
          />
        </div>
        {inicial && (
          <span className="text-xs text-muted">
            {inicial.origen === "ultimo"
              ? `La última vez pagó ${pesos(inicial.monto)}. Cambialo si esta vez es otro precio.`
              : `Precio base de la consulta. Cambialo si a esta persona le cobrás otro.`}
          </span>
        )}
      </label>
      <button type="submit" disabled={guardando || !monto} className={BOTON_PRIMARIO}>
        {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
        Registrar cobro
      </button>
    </form>
  );
}
