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
 * El relleno es un degradé CSS en el contenedor, no un `<radialGradient>` del
 * SVG: un gradiente necesita un id, y con varias caras del mismo nivel en la
 * página (una dentro de un bloque cerrado) el navegador tomaba el de la cara
 * escondida y la visible quedaba sin relleno. Así no hay ids que puedan
 * chocar, y sigue sin hooks (se usa también desde componentes de servidor).
 */
export function CaraRpe({
  valor,
  plana = false,
  className = "",
}: {
  valor: number;
  /** Sólo el trazo, del color del nivel: la del área del alumno. */
  plana?: boolean;
  className?: string;
}) {
  const cara = CARA_RPE[valor];
  if (!cara) return null;
  const claro = mezclar(cara.color, "#ffffff", 0.35);
  const oscuro = mezclar(cara.color, "#000000", 0.28);
  const bocaCerrada = cara.boca.trim().endsWith("Z");
  const rasgos = plana ? cara.color : RASGOS;

  return (
    <span
      aria-hidden="true"
      className={`relative inline-block rounded-full ${className}`}
      style={plana ? { boxShadow: `inset 0 0 0 1.5px ${cara.color}` } : {
        background: `radial-gradient(circle at 38% 30%, ${claro} 0%, ${cara.color} 45%, ${oscuro} 100%)`,
        boxShadow: `0 0 10px -2px ${cara.color}88, inset 0 0 0 1px rgb(255 255 255 / 18%)`,
      }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        {/* Brillo arriba a la izquierda. */}
        {!plana && <ellipse cx="36" cy="24" rx="15" ry="8" fill="#ffffff" opacity={0.28} transform="rotate(-20 36 24)" />}

        {cara.ojos.tipo === "abierto" ? (
          <>
            <circle cx="35" cy="40" r={cara.ojos.radio * 1.55} fill={rasgos} />
            <circle cx="65" cy="40" r={cara.ojos.radio * 1.55} fill={rasgos} />
          </>
        ) : (
          <>
            <path d={cara.ojos.izquierdo} fill="none" stroke={rasgos} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
            <path d={cara.ojos.derecho} fill="none" stroke={rasgos} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        <path
          d={cara.boca}
          fill={bocaCerrada ? rasgos : "none"}
          stroke={rasgos}
          strokeWidth={bocaCerrada ? 3 : 7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
