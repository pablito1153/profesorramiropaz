"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Los casilleros son angostos y el spinner de `type="number"` se come el
 * segundo dígito: "30" se lee "3". No hace falta — acá se escribe el número, y
 * en el celular el teclado ya viene numérico.
 */
const SIN_SPINNERS =
  "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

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
  minimo = 1,
}: {
  valor: number;
  onCommit: (n: number) => void;
  ariaLabel: string;
  className: string;
  /** 0 para los campos de duración: "2 min 0 s" es una entrada válida, "0 series" no. */
  minimo?: number;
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
      min={String(minimo)}
      value={texto}
      aria-label={ariaLabel}
      onFocus={() => {
        enfocado.current = true;
      }}
      onChange={(e) => {
        const crudo = e.target.value;
        setTexto(crudo);
        const n = Number(crudo);
        if (crudo !== "" && Number.isFinite(n) && n >= minimo) onCommit(Math.floor(n));
      }}
      onBlur={() => {
        enfocado.current = false;
        // Al soltar el campo manda el valor confirmado, siempre: si lo tecleado
        // era inválido repone el anterior, y si el consumidor lo reinterpretó
        // (escribir 90 segundos junto a 1 minuto da 2:30) muestra cómo quedó.
        // Dejar "2 : 90" en pantalla se leería como 3:30, que no es lo guardado.
        setTexto(String(valor));
      }}
      className={`${className} ${SIN_SPINNERS}`}
    />
  );
}
