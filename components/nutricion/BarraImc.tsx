import { DOMINIO_BARRA, LIMITES_IMC, SEGMENTOS_BARRA_IMC, formatearDecimal, posicionEnBarra } from "@/lib/imc";

/**
 * Barra de rangos de IMC (bajo peso/saludable/sobrepeso/obesidad) con un
 * indicador en la posición del IMC actual. El dominio visual está
 * clampeado (ver `DOMINIO_BARRA` en lib/imc.ts): un IMC extremo se marca
 * pegado a un extremo de la barra en vez de romper el layout.
 */
export function BarraImc({ imc, posicionBarra }: { imc: number; posicionBarra: number }) {
  return (
    <div
      role="img"
      aria-label={`IMC ${formatearDecimal(imc)} dentro de la escala de bajo peso a obesidad`}
      className="flex flex-col gap-2"
    >
      <div className="relative h-4 w-full">
        <div className="flex h-full w-full overflow-hidden rounded-full">
          {SEGMENTOS_BARRA_IMC.map((segmento) => (
            <span
              key={segmento.categoria}
              aria-hidden="true"
              style={{ width: `${segmento.anchoPorcentaje}%`, backgroundColor: segmento.color }}
            />
          ))}
        </div>
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-night"
          style={{ left: `${posicionBarra}%`, boxShadow: "0 0 0 3px rgb(6 13 25 / 60%)" }}
        />
      </div>

      <div aria-hidden="true" className="relative h-4 text-[0.625rem] font-bold text-muted">
        {LIMITES_IMC.map((limite) => (
          <span
            key={limite}
            className="absolute -translate-x-1/2"
            style={{ left: `${posicionEnBarra(limite)}%` }}
          >
            {formatearDecimal(limite, limite % 1 === 0 ? 0 : 1)}
          </span>
        ))}
      </div>

      {/* Referencia de colores como leyenda (no alineada a cada tramo): en
          mobile los tramos son demasiado angostos para un texto propio
          debajo de cada uno sin solaparse, así que se listan aparte y
          envuelven en la línea que haga falta. */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[0.625rem] text-muted">
        {SEGMENTOS_BARRA_IMC.map((segmento) => (
          <span key={segmento.categoria} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: segmento.color }}
            />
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
