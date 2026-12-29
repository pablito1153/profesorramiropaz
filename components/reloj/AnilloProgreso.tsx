"use client";

import { useState } from "react";
import type { TonoReloj } from "@/lib/reloj-visual";

const COLORES: Record<TonoReloj, string> = {
  base: "#df2a38",
  urgente: "#ff8a80",
  pausa: "#6b7686",
  listo: "var(--color-emerald-400)",
};

const CAJA = 200;
const CENTRO = CAJA / 2;

/**
 * El anillo de los relojes: una pista oscura y un arco liso que se llena hasta
 * donde llega el progreso. Opcionalmente, afuera, un arco por minuto (en EMOM:
 * los pasados, encendidos).
 *
 * `progreso` es la parte llena, de 0 a 1. Se mueve con una transición del
 * mismo largo que el repintado del reloj, así avanza continuo aunque el número
 * cambie de a saltos. Los saltos grandes (el minuto nuevo de un EMOM, que
 * vuelve a llenarse) usan una curva más larga y con freno: se ven como una
 * recarga, no como un tirón.
 *
 * Todo lo que va adentro (los dígitos, una etiqueta) llega como `children`,
 * centrado sobre el anillo.
 */
export function AnilloProgreso({
  progreso,
  tono,
  chico = false,
  marcas,
  className = "",
  children,
}: {
  progreso: number;
  tono: TonoReloj;
  /** Para los de pocos píxeles: el trazo más grueso. */
  chico?: boolean;
  /** Corona exterior: `total` minutos, los primeros `hechas` encendidos y el que sigue resaltado. */
  marcas?: { total: number; hechas: number };
  /** Tamaño (ej. `h-72 w-72`) y ubicación: el anillo llena su caja. */
  className?: string;
  children?: React.ReactNode;
}) {
  const color = COLORES[tono];
  const conMarcas = marcas !== undefined && marcas.total > 0;
  const grosor = chico ? 24 : 12;
  const radioAnillo = CENTRO - grosor / 2 - (conMarcas ? 14 : 3);
  const perimetro = 2 * Math.PI * radioAnillo;
  const lleno = Math.min(1, Math.max(0, progreso));

  // Un salto grande entre un repintado y el siguiente (la recarga del minuto)
  // se anima más largo y con freno; lo demás, lineal y al ritmo del reloj.
  // (Patrón de React para recordar el valor del render anterior sin refs.)
  const [anterior, setAnterior] = useState(lleno);
  const [salto, setSalto] = useState(false);
  if (lleno !== anterior) {
    setSalto(Math.abs(lleno - anterior) > 0.25);
    setAnterior(lleno);
  }
  const transicion = salto ? "600ms cubic-bezier(0.23, 1, 0.32, 1)" : "260ms linear";

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <svg viewBox={`0 0 ${CAJA} ${CAJA}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        {conMarcas &&
          Array.from({ length: marcas.total }, (_, i) => {
            const radio = CENTRO - 3;
            const tramo = 1 / marcas.total;
            const hueco = Math.min(0.012, tramo * 0.3);
            const punto = (vuelta: number) => {
              const angulo = vuelta * 2 * Math.PI - Math.PI / 2;
              return `${(CENTRO + Math.cos(angulo) * radio).toFixed(2)} ${(CENTRO + Math.sin(angulo) * radio).toFixed(2)}`;
            };
            const actual = i === marcas.hechas;
            return (
              <path
                key={i}
                d={`M${punto(i * tramo + hueco)}A${radio} ${radio} 0 ${tramo - hueco > 0.5 ? 1 : 0} 1 ${punto((i + 1) * tramo - hueco)}`}
                fill="none"
                strokeWidth={actual ? 5 : 3}
                stroke={i < marcas.hechas ? color : actual ? "var(--color-ink)" : "rgb(255 255 255 / 14%)"}
              />
            );
          })}

        <circle cx={CENTRO} cy={CENTRO} r={radioAnillo} fill="none" stroke="rgb(255 255 255 / 10%)" strokeWidth={grosor} />
        <circle
          cx={CENTRO}
          cy={CENTRO}
          r={radioAnillo}
          fill="none"
          // Vacío del todo no se dibuja: la punta redonda dejaría un puntito.
          stroke={lleno > 0.001 ? color : "transparent"}
          strokeWidth={grosor}
          strokeLinecap="round"
          strokeDasharray={perimetro}
          strokeDashoffset={perimetro * (1 - lleno)}
          transform={`rotate(-90 ${CENTRO} ${CENTRO})`}
          style={{ transition: `stroke-dashoffset ${transicion}, stroke 300ms` }}
        />
      </svg>

      <div className="relative flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
