"use client";

import { useCallback, useMemo } from "react";
import { Modelo3D } from "./Modelo3D";

/** Cuántos discos por lado entran bien en la barra. */
const TOPE_DISCOS = 7;

/** La barra que se carga con los entrenamientos de la semana: un disco por lado por cada uno. */
export function PesasSemana({
  hechos,
  total,
  festejo = false,
  nombre,
  alCompletar,
}: {
  hechos: number;
  total: number;
  /** En el festejo los anteriores ya están puestos y el de hoy entra solo, con un golpe. */
  festejo?: boolean;
  /** De quién son los discos (`nombreEnDisco`); si no, de Rami. */
  nombre?: string | null;
  /** Avisa cuando entró el último disco. Que sea siempre la misma función. */
  alCompletar?: () => void;
}) {
  const lugares = Math.min(TOPE_DISCOS, Math.max(total, 1));
  const puestos = Math.min(hechos, lugares);
  const crear = useCallback(
    async (canvas: HTMLCanvasElement) =>
      (await import("./pesas-escena")).crearPesas(canvas, {
        hechos: puestos,
        total: lugares,
        entran: festejo ? Math.min(1, puestos) : puestos,
        espera: festejo ? 0.75 : 0.25,
        conGolpe: festejo,
        nombre: nombre || "RAMIRO PAZ",
        alCompletar,
      }),
    [puestos, lugares, festejo, nombre, alCompletar],
  );
  const quieto = useMemo(() => <PesasQuietas hechos={puestos} total={lugares} />, [puestos, lugares]);
  return (
    <Modelo3D crear={crear} quieto={quieto} pista="Tocala o girala" recuerdo="rp-pesas-tocadas" className="modelo-ancho modelo-pesas" />
  );
}

/** La misma barra sin 3D: mientras carga, con ahorro de datos o con "reducir movimiento". */
function PesasQuietas({ hechos, total }: { hechos: number; total: number }) {
  const grueso = Math.min(15, 84 / total);
  return (
    <svg viewBox="0 0 320 130" className="absolute inset-x-4 top-1/2 -translate-y-1/2">
      <rect x="106" y="62" width="108" height="6" fill="#8b94a1" />
      {[-1, 1].map((lado) => (
        <g key={lado} transform={`translate(160 65) scale(${lado} 1)`}>
          <rect x="54" y="-5" width={total * grueso + 16} height="10" rx="1.5" fill="#a9b1bd" />
          <rect x="50" y="-10" width="6" height="20" rx="1.5" fill="#c9ced6" />
          {Array.from({ length: total }, (_, i) => (
            <rect
              key={i}
              x={58 + i * grueso}
              y="-52"
              width={grueso - 2}
              height="104"
              rx="3"
              fill={i < hechos ? "var(--color-blue)" : "none"}
              stroke={i < hechos ? "none" : "rgb(159 176 200 / 45%)"}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
