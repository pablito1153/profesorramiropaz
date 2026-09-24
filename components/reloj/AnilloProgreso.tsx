"use client";

import { useId, useState } from "react";
import type { TonoReloj } from "@/lib/reloj-visual";

/**
 * Tema de color del anillo: `ambar` en los bloques cronometrados (AMRAP/EMOM,
 * el mismo amarillo que los marca en toda la app) y `coral` en el
 * entrenamiento de siempre (cronómetro de una serie, descanso).
 */
export type TemaReloj = "ambar" | "coral";

/** Degradé (inicio → fin) y color del brillo de cada tono. */
const COLORES: Record<TemaReloj, Record<TonoReloj, { desde: string; hasta: string; brillo: string }>> = {
  ambar: {
    base: { desde: "#fde047", hasta: "#f97316", brillo: "rgb(250 204 21 / 55%)" },
    urgente: { desde: "#ff8a80", hasta: "#e11d2e", brillo: "rgb(255 92 92 / 60%)" },
    pausa: { desde: "#6b7686", hasta: "#3a4455", brillo: "transparent" },
    listo: { desde: "#6ee7b7", hasta: "#059669", brillo: "rgb(16 185 129 / 55%)" },
  },
  coral: {
    base: { desde: "#f59aa1", hasta: "#c91725", brillo: "rgb(237 100 110 / 55%)" },
    urgente: { desde: "#ffb4a8", hasta: "#ff5c5c", brillo: "rgb(255 92 92 / 60%)" },
    pausa: { desde: "#6b7686", hasta: "#3a4455", brillo: "transparent" },
    listo: { desde: "#6ee7b7", hasta: "#059669", brillo: "rgb(16 185 129 / 55%)" },
  },
};

const CAJA = 200;
const CENTRO = CAJA / 2;

/**
 * Anillo de progreso de los relojes: una pista oscura, el arco lleno con
 * degradé y brillo de su propio color (sin sombras grises, ver DESIGN.md) y un
 * punto de luz en la punta. Opcionalmente, una corona exterior de marcas (en
 * EMOM, una por minuto: las pasadas encendidas).
 *
 * `progreso` es la parte llena, de 0 a 1. Se mueve con una transición del
 * mismo largo que el repintado del reloj, así el arco avanza continuo aunque
 * el número cambie de a saltos. Los saltos grandes (el minuto nuevo de un
 * EMOM, que vuelve a llenarse) usan una curva más larga y con freno: se ven
 * como una recarga, no como un tirón.
 *
 * Todo lo que va adentro (los dígitos, una etiqueta) llega como `children`,
 * centrado sobre el anillo.
 */
export function AnilloProgreso({
  progreso,
  tema,
  tono,
  grosor = 11,
  marcas,
  className = "",
  children,
}: {
  progreso: number;
  tema: TemaReloj;
  tono: TonoReloj;
  /** Ancho del trazo en unidades de un anillo de 200. */
  grosor?: number;
  /** Corona exterior: `total` marcas, las primeras `hechas` encendidas y la `actual` resaltada. */
  marcas?: { total: number; hechas: number };
  /** Tamaño (ej. `h-72 w-72`) y ubicación: el anillo llena su caja. */
  className?: string;
  children?: React.ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const colores = COLORES[tema][tono];
  const conMarcas = marcas !== undefined && marcas.total > 0;
  const radio = CENTRO - grosor / 2 - (conMarcas ? 14 : 4);
  const perimetro = 2 * Math.PI * radio;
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
        <defs>
          <linearGradient id={`degrade-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colores.desde} />
            <stop offset="100%" stopColor={colores.hasta} />
          </linearGradient>
        </defs>

        {conMarcas &&
          Array.from({ length: marcas.total }, (_, i) => {
            // Con muchos minutos las marcas se afinan para no pegarse entre sí.
            const angulo = (i / marcas.total) * 2 * Math.PI - Math.PI / 2;
            const largo = marcas.total > 40 ? 4 : 6;
            const r1 = CENTRO - 3;
            const r2 = r1 - largo;
            const encendida = i < marcas.hechas;
            const actual = i === marcas.hechas;
            return (
              <line
                key={i}
                x1={CENTRO + Math.cos(angulo) * r1}
                y1={CENTRO + Math.sin(angulo) * r1}
                x2={CENTRO + Math.cos(angulo) * r2}
                y2={CENTRO + Math.sin(angulo) * r2}
                strokeWidth={marcas.total > 40 ? 1.6 : 2.4}
                strokeLinecap="round"
                stroke={encendida || actual ? `url(#degrade-${id})` : "var(--color-surface-high)"}
                opacity={actual ? 1 : encendida ? 0.55 : 1}
              />
            );
          })}

        {/* Pista */}
        <circle cx={CENTRO} cy={CENTRO} r={radio} fill="none" stroke="rgb(255 255 255 / 6%)" strokeWidth={grosor} />
        <circle cx={CENTRO} cy={CENTRO} r={radio} fill="none" stroke="var(--color-surface-high)" strokeWidth={grosor - 3} opacity={0.6} />

        {/* Arco lleno: arranca arriba y avanza en sentido horario */}
        <g transform={`rotate(-90 ${CENTRO} ${CENTRO})`}>
          <circle
            cx={CENTRO}
            cy={CENTRO}
            r={radio}
            fill="none"
            stroke={`url(#degrade-${id})`}
            strokeWidth={grosor}
            strokeLinecap="round"
            strokeDasharray={perimetro}
            strokeDashoffset={perimetro * (1 - lleno)}
            style={{
              transition: `stroke-dashoffset ${transicion}, stroke 300ms`,
              filter: `drop-shadow(0 0 ${grosor * 0.9}px ${colores.brillo})`,
              opacity: lleno <= 0.001 ? 0 : 1,
            }}
          />
        </g>

        {/* Punto de luz en la punta del arco (lleno del todo no tiene punta: es un logro, no un avance) */}
        {lleno > 0.001 && lleno < 0.999 && tono !== "pausa" && (
          <g style={{ transform: `rotate(${lleno * 360}deg)`, transformOrigin: `${CENTRO}px ${CENTRO}px`, transition: `transform ${transicion}` }}>
            <circle cx={CENTRO} cy={CENTRO - radio} r={grosor * 0.62} fill="#fff" opacity={0.95} style={{ filter: `drop-shadow(0 0 6px ${colores.brillo})` }} />
          </g>
        )}
      </svg>

      <div className="relative flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
