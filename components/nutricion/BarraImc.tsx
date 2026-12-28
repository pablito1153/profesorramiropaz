import type { CSSProperties } from "react";
import { DOMINIO_BARRA, LIMITES_IMC, SEGMENTOS_BARRA_IMC, formatearDecimal, posicionEnBarra } from "@/lib/imc";

const PUNTOS = DOMINIO_BARRA.max - DOMINIO_BARRA.min;

/**
 * La escala de IMC (bajo peso/saludable/sobrepeso/obesidad): una raya por
 * punto, los rangos en color y la aguja en el IMC actual. El dominio visual
 * está clampeado (ver `DOMINIO_BARRA` en lib/imc.ts): un IMC extremo se marca
 * pegado a un extremo en vez de romper el layout.
 */
export function BarraImc({ imc, posicionBarra }: { imc: number; posicionBarra: number }) {
  return (
    <div
      role="img"
      aria-label={`IMC ${formatearDecimal(imc)} dentro de la escala de bajo peso a obesidad`}
      className="flex flex-col gap-2 pt-2"
    >
      <div aria-hidden="true" className="relative" style={{ "--parte": `${posicionBarra}%` } as CSSProperties}>
        <div
          className="h-5"
          style={{
            background: `repeating-linear-gradient(to right, var(--marca-grande) 0 1px, transparent 1px calc((100% - 1px) / ${PUNTOS}))`,
          }}
        />
        <div className="flex h-1.5 gap-0.5">
          {SEGMENTOS_BARRA_IMC.map((segmento) => (
            <span key={segmento.categoria} style={{ width: `${segmento.anchoPorcentaje}%`, backgroundColor: segmento.color }} />
          ))}
        </div>
        <i className="escala-aguja -ml-px" />
      </div>

      <div aria-hidden="true" className="relative h-5 text-sm tabular-nums text-body">
        {LIMITES_IMC.map((limite) => (
          <span key={limite} className="absolute -translate-x-1/2" style={{ left: `${posicionEnBarra(limite)}%` }}>
            {formatearDecimal(limite, limite % 1 === 0 ? 0 : 1)}
          </span>
        ))}
      </div>

      {/* Referencia de colores como leyenda (no alineada a cada tramo): en
          mobile los tramos son demasiado angostos para un texto propio
          debajo de cada uno sin solaparse, así que se listan aparte y
          envuelven en la línea que haga falta. */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-body">
        {SEGMENTOS_BARRA_IMC.map((segmento) => (
          <span key={segmento.categoria} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-3" style={{ backgroundColor: segmento.color }} />
            {segmento.etiqueta}
          </span>
        ))}
      </div>

      <span className="sr-only">
        Dominio de la barra: de {DOMINIO_BARRA.min} a {DOMINIO_BARRA.max} de IMC.
      </span>
    </div>
  );
}
