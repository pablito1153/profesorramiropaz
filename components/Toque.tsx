"use client";

import type { HTMLAttributes } from "react";

/**
 * Un botón que sigue andando adentro de un `<fieldset disabled>`: la vista
 * previa del profe es la pantalla del alumno deshabilitada, y ahí un `<button>`
 * no responde. Va sólo para lo que es mirar (abrir un ejercicio, un video, una
 * indicación), nunca para cargar datos.
 */
export function Toque({ onTocar, children, ...resto }: { onTocar: (elemento: HTMLElement) => void } & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      {...resto}
      role="button"
      tabIndex={0}
      onClick={(e) => onTocar(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        // Un <span> no dispara click con Enter/Espacio como un <button> (y el espacio scrollea).
        e.preventDefault();
        onTocar(e.currentTarget);
      }}
    >
      {children}
    </span>
  );
}
