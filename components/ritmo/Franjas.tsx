import type { CSSProperties } from "react";

/** El avance en diagonales, como las del logo: una franja por cada cosa a completar, llena si ya está hecha. */
export function Franjas({ total, hechas, className = "" }: { total: number; hechas: number; className?: string }) {
  if (total === 0) return null;
  return (
    <span aria-hidden="true" className={`franjas ${total > 20 ? "franjas-muchas" : ""} ${className}`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} data-llena={i < hechas || undefined} style={{ "--turno": i } as CSSProperties} />
      ))}
    </span>
  );
}
