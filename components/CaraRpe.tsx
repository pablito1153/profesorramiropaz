import { CARA_RPE } from "@/lib/rpe";

/** Mezcla un color "#rrggbb" hacia otro, `t` entre 0 (el primero) y 1 (el segundo). */
function mezclar(a: string, b: string, t: number): string {
  const canal = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(canal(a, i) + (canal(b, i) - canal(a, i)) * t).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Rasgos (ojos, boca) en el azul noche de la app: sobre el relleno de color se leen a cualquier tamaño. */
const RASGOS = "#0b1320";

/**
 * Carita de esfuerzo percibido, de feliz/enérgico (RPE 1) a jadeando (RPE 10).
 * Cara llena del color del nivel (con un degradé suave y un brillo arriba,
 * como un emoji plano) y rasgos oscuros y gruesos: el trazo fino de antes se
 * perdía en los tamaños chicos. Colores y gestos salen de `CARA_RPE`.
 * Decorativa: el valor ya se lee en texto al lado.
 *
 * Sin hooks (se usa también desde componentes de servidor): el id del
 * degradé sale del nivel, y dos caras del mismo nivel comparten uno idéntico.
 */
export function CaraRpe({ valor, className }: { valor: number; className?: string }) {
  const cara = CARA_RPE[valor];
  if (!cara) return null;
  const id = `cara-rpe-${valor}`;
  const claro = mezclar(cara.color, "#ffffff", 0.35);
  const oscuro = mezclar(cara.color, "#000000", 0.28);
  const bocaCerrada = cara.boca.trim().endsWith("Z");

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className} style={{ filter: `drop-shadow(0 0 6px ${cara.color}55)` }}>
      <defs>
        <radialGradient id={id} cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor={claro} />
          <stop offset="60%" stopColor={cara.color} />
          <stop offset="100%" stopColor={oscuro} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill={`url(#${id})`} />
      {/* Brillo arriba a la izquierda y un filo claro en el borde. */}
      <ellipse cx="36" cy="24" rx="15" ry="8" fill="#ffffff" opacity={0.28} transform="rotate(-20 36 24)" />
      <circle cx="50" cy="50" r="45" fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={2} />

      {cara.ojos.tipo === "abierto" ? (
        <>
          <circle cx="35" cy="40" r={cara.ojos.radio * 1.55} fill={RASGOS} />
          <circle cx="65" cy="40" r={cara.ojos.radio * 1.55} fill={RASGOS} />
        </>
      ) : (
        <>
          <path d={cara.ojos.izquierdo} fill="none" stroke={RASGOS} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
          <path d={cara.ojos.derecho} fill="none" stroke={RASGOS} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      <path
        d={cara.boca}
        fill={bocaCerrada ? RASGOS : "none"}
        stroke={RASGOS}
        strokeWidth={bocaCerrada ? 3 : 7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
