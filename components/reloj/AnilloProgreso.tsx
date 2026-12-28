"use client";

import { useId, useState } from "react";
import type { TonoReloj } from "@/lib/reloj-visual";

const COLORES: Record<TonoReloj, string> = {
  base: "var(--color-blue-light)",
  urgente: "#ff8a80",
  pausa: "#6b7686",
  listo: "var(--color-emerald-400)",
};

const CAJA = 200;
const CENTRO = CAJA / 2;

/**
 * El cuadrante de los relojes: una corona de rayitas, encendidas hasta donde
 * llega el progreso, y la aguja en la punta. Opcionalmente, afuera, un arco por
 * minuto (en EMOM: los pasados, encendidos).
 *
 * `progreso` es la parte llena, de 0 a 1. Se mueve con una transición del
 * mismo largo que el repintado del reloj, así avanza continuo aunque el número
 * cambie de a saltos. Los saltos grandes (el minuto nuevo de un EMOM, que
 * vuelve a llenarse) usan una curva más larga y con freno: se ven como una
 * recarga, no como un tirón.
 *
 * Todo lo que va adentro (los dígitos, una etiqueta) llega como `children`,
 * centrado sobre el cuadrante.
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
  /** Para los de pocos píxeles: menos rayitas y más gruesas. */
  chico?: boolean;
  /** Corona exterior: `total` minutos, los primeros `hechas` encendidos y el que sigue resaltado. */
  marcas?: { total: number; hechas: number };
  /** Tamaño (ej. `h-72 w-72`) y ubicación: el cuadrante llena su caja. */
  className?: string;
  children?: React.ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const color = COLORES[tono];
  const conMarcas = marcas !== undefined && marcas.total > 0;
  const borde = CENTRO - (conMarcas ? 13 : 3);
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

  /** Una corona de `cuantas` rayitas pegada al borde. */
  const corona = (cuantas: number, largo: number, ancho: number, stroke: string) => {
    const radio = borde - largo / 2;
    const paso = (2 * Math.PI * radio) / cuantas;
    return (
      <circle
        cx={CENTRO}
        cy={CENTRO}
        r={radio}
        fill="none"
        stroke={stroke}
        strokeWidth={largo}
        strokeDasharray={`${ancho} ${paso - ancho}`}
        strokeDashoffset={ancho / 2}
      />
    );
  };
  const chicas = (stroke: string) => (chico ? corona(24, 24, 7, stroke) : corona(60, 8, 1.4, stroke));
  const grandes = (stroke: string) => (chico ? null : corona(12, 15, 2.4, stroke));
  const radioMascara = borde - 14;
  const perimetro = 2 * Math.PI * radioMascara;

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <svg viewBox={`0 0 ${CAJA} ${CAJA}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <mask id={`lleno-${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width={CAJA} height={CAJA}>
          <circle
            cx={CENTRO}
            cy={CENTRO}
            r={radioMascara}
            fill="none"
            stroke="#fff"
            strokeWidth={34}
            strokeDasharray={perimetro}
            strokeDashoffset={perimetro * (1 - lleno)}
            transform={`rotate(-90 ${CENTRO} ${CENTRO})`}
            style={{ transition: `stroke-dashoffset ${transicion}` }}
          />
        </mask>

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
                stroke={i < marcas.hechas ? color : actual ? "var(--color-ink)" : "var(--marca-chica)"}
              />
            );
          })}

        <g transform={`rotate(-90 ${CENTRO} ${CENTRO})`}>
          {chicas("var(--marca-chica)")}
          {grandes("var(--marca-grande)")}
        </g>
        <g mask={`url(#lleno-${id})`} style={{ color, transition: "color 300ms" }}>
          <g transform={`rotate(-90 ${CENTRO} ${CENTRO})`}>
            {chicas("currentColor")}
            {grandes("currentColor")}
          </g>
        </g>

        {/* La aguja, en la punta (lleno del todo no tiene punta: es un logro, no un avance). */}
        {lleno > 0.001 && lleno < 0.999 && !chico && (
          <g style={{ transform: `rotate(${lleno * 360}deg)`, transformOrigin: `${CENTRO}px ${CENTRO}px`, transition: `transform ${transicion}` }}>
            <path
              d={`M${CENTRO} ${CENTRO - borde + 19}l5 9h-10z M${CENTRO - 1} ${CENTRO - borde - 2}h2v20h-2z`}
              fill={tono === "pausa" ? color : "var(--color-ink)"}
            />
          </g>
        )}
      </svg>

      <div className="relative flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
