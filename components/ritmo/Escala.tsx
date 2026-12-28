import type { CSSProperties } from "react";

/** El avance en una escala graduada: una marca grande por cada cosa a completar y la aguja en lo que ya está hecho. */
export function Escala({ total, hechas, className = "" }: { total: number; hechas: number; className?: string }) {
  if (total === 0) return null;
  const medidas = { "--total": total, "--entre": total > 14 ? 2 : 5, "--parte": `${Math.min(1, hechas / total) * 100}%` } as CSSProperties;
  return (
    <span aria-hidden="true" className={`escala ${className}`} style={medidas}>
      <i className="escala-llena" />
      <i className="escala-aguja" />
    </span>
  );
}
