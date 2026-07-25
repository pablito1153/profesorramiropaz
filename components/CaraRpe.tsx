import { CARA_RPE } from "@/lib/rpe";

/**
 * Carita outline-only (sin relleno) de feliz/enérgico (RPE 1) a cansado
 * (RPE 10): el trazo cambia de color según el nivel. Decorativa: el valor
 * ya se lee en texto al lado.
 */
export function CaraRpe({ valor, className }: { valor: number; className?: string }) {
  const cara = CARA_RPE[valor];
  if (!cara) return null;

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <circle cx="50" cy="50" r="45" fill="none" stroke={cara.color} strokeWidth={5} />
      {cara.ojos.tipo === "abierto" ? (
        <>
          <circle cx="35" cy="40" r={cara.ojos.radio} fill="none" stroke={cara.color} strokeWidth={3.5} />
          <circle cx="65" cy="40" r={cara.ojos.radio} fill="none" stroke={cara.color} strokeWidth={3.5} />
        </>
      ) : (
        <>
          <path d={cara.ojos.izquierdo} fill="none" stroke={cara.color} strokeWidth={3.5} strokeLinecap="round" />
          <path d={cara.ojos.derecho} fill="none" stroke={cara.color} strokeWidth={3.5} strokeLinecap="round" />
        </>
      )}
      <path d={cara.boca} fill="none" stroke={cara.color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
