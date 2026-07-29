"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Input numérico controlado que se puede vaciar mientras se escribe: un
 * `<input type="number">` controlado a secas fuerza un valor en cada tecleo
 * (si el campo queda vacío, `Number("")` no es válido y hay que decidir algo
 * ya mismo), lo que hace que aparezca un "1" apenas se borra el número. Acá
 * el texto que se ve mientras se escribe es independiente del valor
 * confirmado: sólo se llama a `onCommit` cuando lo tecleado es un entero
 * positivo válido, y sólo al perder el foco con el campo inválido/vacío se
 * repone el último valor confirmado (nunca se llega a confirmar vacío).
 */
export function InputNumeroSerie({
  valor,
  onCommit,
  ariaLabel,
  className,
}: {
  valor: number;
  onCommit: (n: number) => void;
  ariaLabel: string;
  className: string;
}) {
  const [texto, setTexto] = useState(String(valor));
  const enfocado = useRef(false);

  // Si `valor` cambia por otra vía (ej. se editó la cantidad de series y este
  // casillero pasó a representar otra serie) y el usuario no está escribiendo
  // acá ahora mismo, el texto se sincroniza. Mientras está enfocado, el texto
  // que ve el usuario manda.
  useEffect(() => {
    if (!enfocado.current) setTexto(String(valor));
  }, [valor]);

  return (
    <input
      type="number"
      inputMode="numeric"
      min="1"
      value={texto}
      aria-label={ariaLabel}
      onFocus={() => {
        enfocado.current = true;
      }}
      onChange={(e) => {
        const crudo = e.target.value;
        setTexto(crudo);
        const n = Number(crudo);
        if (crudo !== "" && Number.isFinite(n) && n > 0) onCommit(Math.floor(n));
      }}
      onBlur={() => {
        enfocado.current = false;
        const n = Number(texto);
        if (texto === "" || !Number.isFinite(n) || n <= 0) setTexto(String(valor));
      }}
      className={className}
    />
  );
}
