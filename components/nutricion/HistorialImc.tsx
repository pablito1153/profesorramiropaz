"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { fechaCortaConAnio } from "@/lib/fecha";
import { calcularImc, clasificarImc, formatearDecimal } from "@/lib/imc";
import type { MedicionImc } from "@/lib/nutricion-imc";
import { listarHistorialImcAction } from "@/app/nutricion/imc/actions";

type EstadoHistorial =
  | { tipo: "cargando" }
  | { tipo: "listo"; mediciones: MedicionImc[] }
  | { tipo: "error"; mensaje: string };

/**
 * Sheet con el historial completo de mediciones, de la más reciente a la
 * más vieja. Se pide al servidor recién al abrirse (no en la carga inicial
 * de Nutrición): la card principal sólo necesita la última medición.
 */
export function HistorialImc({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const [estado, setEstado] = useState<EstadoHistorial>({ tipo: "cargando" });

  // Vuelve a "cargando" cada vez que se abre — ajuste de estado durante el
  // render (no en el efecto), mismo criterio que `origenPrevio` en
  // CopiarDia.tsx. El efecto de abajo sólo dispara el pedido al servidor.
  const [abiertoPrevio, setAbiertoPrevio] = useState(abierto);
  if (abierto !== abiertoPrevio) {
    setAbiertoPrevio(abierto);
    if (abierto) setEstado({ tipo: "cargando" });
  }

  useEffect(() => {
    if (!abierto) return;
    let cancelado = false;
    listarHistorialImcAction().then((resultado) => {
      if (cancelado) return;
      setEstado(
        resultado.ok
          ? { tipo: "listo", mediciones: resultado.mediciones }
          : { tipo: "error", mensaje: resultado.error },
      );
    });
    return () => {
      cancelado = true;
    };
  }, [abierto]);

  return (
    <HojaInferior abierto={abierto} etiqueta="Historial de IMC" onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Nutrición</p>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
            Historial de IMC
          </h2>
        </div>

        {estado.tipo === "cargando" && (
          <div className="flex items-center justify-center gap-2 py-10 text-muted">
            <Loader2 className="h-5 w-5 animate-spin text-verde-light" />
            Cargando…
          </div>
        )}

        {estado.tipo === "error" && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            {estado.mensaje}
          </div>
        )}

        {estado.tipo === "listo" && estado.mediciones.length === 0 && (
          <p className="py-6 text-center text-sm text-muted">Todavía no hay mediciones registradas.</p>
        )}

        {estado.tipo === "listo" && estado.mediciones.length > 0 && (
          <ul className="flex flex-col gap-2">
            {estado.mediciones.map((medicion) => {
              const clasificacion = clasificarImc(calcularImc(medicion.pesoKg, medicion.alturaCm));
              return (
                <li key={medicion.id} className="rounded-lg border border-surface-high bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-ink">{fechaCortaConAnio(medicion.fecha)}</span>
                    <span
                      className="rounded-full px-2.5 py-1 text-[0.6875rem] font-bold text-night"
                      style={{ backgroundColor: clasificacion.color }}
                    >
                      {clasificacion.etiqueta}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-body">
                    {formatearDecimal(medicion.pesoKg)} kg · {formatearDecimal(medicion.alturaCm)} cm · IMC{" "}
                    {formatearDecimal(clasificacion.imc)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </HojaInferior>
  );
}
