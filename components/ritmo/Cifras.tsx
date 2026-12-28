"use client";

import { useEffect, useRef, useState } from "react";

type Valor = string | number;

const DURACION = 900;
/** Los números de "1 h 30 min" o "7.500 kg", con sus puntos de miles. */
const NUMERO = /\d+(?:\.\d{3})*/g;

/** El texto con todos sus números a una parte de su valor (de 0 a 1). */
function aMedias(texto: string, parte: number): string {
  return texto.replace(NUMERO, (n) => Math.round(Number(n.replaceAll(".", "")) * parte).toLocaleString("es-AR"));
}

/** "1 h 30 min" o "7.500 kg": el número grande y la unidad chica, así entra y se lee mejor. */
function conUnidades(texto: string) {
  return texto.split(/([a-z]+)/i).map((parte, i) => (i % 2 ? <span key={i} className="text-[0.6em]">{parte}</span> : parte));
}

/** Un número que sube hasta su valor la primera vez que se ve, como el visor de una balanza. */
function Cifra({ valor }: { valor: Valor }) {
  const texto = String(valor);
  const ref = useRef<HTMLSpanElement>(null);
  const [parte, setParte] = useState(1);

  useEffect(() => {
    const caja = ref.current;
    if (!caja || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let pedido = 0;
    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      observador.disconnect();
      const inicio = performance.now();
      const paso = (ahora: number) => {
        const t = Math.min(1, Math.max(0, (ahora - inicio) / DURACION));
        setParte(1 - (1 - t) ** 4);
        if (t < 1) pedido = requestAnimationFrame(paso);
      };
      paso(inicio);
    });
    observador.observe(caja);
    return () => {
      observador.disconnect();
      cancelAnimationFrame(pedido);
    };
  }, []);

  return (
    <span ref={ref} className="grid">
      {/* El valor final reserva el ancho, para que nada se corra mientras cuenta. */}
      <span className="invisible col-start-1 row-start-1">{conUnidades(texto)}</span>
      <span className="col-start-1 row-start-1">{conUnidades(parte === 1 ? texto : aMedias(texto, parte))}</span>
    </span>
  );
}

/** Números grandes en fila, sin recuadro. Cuando son cuatro, en el celular van de a dos. */
export function Cifras({
  datos,
  enColumnas = false,
  className = "",
}: {
  /** `clase` le da color al número. */
  datos: { valor: Valor; etiqueta: string; clase?: string }[];
  /** Repartidas en tres columnas en vez de una fila que se acomoda. */
  enColumnas?: boolean;
  className?: string;
}) {
  return (
    <dl
      className={`${
        enColumnas ? "grid grid-cols-[1fr_1fr_auto] gap-3" : `gap-x-8 gap-y-5 ${datos.length === 4 ? "grid grid-cols-2 sm:flex" : "flex flex-wrap"}`
      } ${className}`}
    >
      {datos.map(({ valor, etiqueta, clase = "text-ink" }) => (
        // `dt` antes que `dd` en el DOM (así se asocian) y dado vuelta en pantalla: la cifra arriba.
        <div key={etiqueta} className="flex flex-col-reverse justify-end gap-1.5">
          <dt className="text-sm leading-tight text-muted">{etiqueta}</dt>
          <dd className={`font-display text-4xl whitespace-nowrap leading-none tabular-nums ${clase}`}>
            <Cifra valor={valor} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
