import type { ReactNode } from "react";

/** "1 h 30 min" o "7.500 kg": el número grande y la unidad chica, así entra y se lee mejor. */
function conUnidades(valor: ReactNode): ReactNode {
  if (typeof valor !== "string") return valor;
  return valor.split(/([a-z]+)/i).map((parte, i) => (i % 2 ? <span key={i} className="text-[0.6em]">{parte}</span> : parte));
}

/** Números grandes en fila, sin recuadro. Cuando son cuatro, en el celular van de a dos. */
export function Cifras({
  datos,
  enColumnas = false,
  className = "",
}: {
  /** `clase` le da color al número. */
  datos: { valor: ReactNode; etiqueta: string; clase?: string }[];
  /** Repartidas en tres columnas en vez de una fila que se acomoda. */
  enColumnas?: boolean;
  className?: string;
}) {
  return (
    <dl className={`${
        enColumnas ? "grid grid-cols-[1fr_1fr_auto] gap-3" : `gap-x-7 gap-y-4 ${datos.length === 4 ? "grid grid-cols-2 sm:flex" : "flex flex-wrap"}`
      } ${className}`}>
      {datos.map(({ valor, etiqueta, clase = "text-ink" }) => (
        // `dt` antes que `dd` en el DOM (así se asocian) y dado vuelta en pantalla: la cifra arriba.
        <div key={etiqueta} className="flex flex-col-reverse justify-end gap-1">
          <dt className="text-sm leading-tight text-muted">{etiqueta}</dt>
          <dd className={`font-display text-4xl whitespace-nowrap uppercase leading-none tabular-nums ${clase}`}>{conUnidades(valor)}</dd>
        </div>
      ))}
    </dl>
  );
}
