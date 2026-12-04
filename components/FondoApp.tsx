"use client";

import { usePathname } from "next/navigation";
import { NoiseField } from "@/components/ui/noise-field";

type TemaFondo = "rojo" | "verde" | "celeste";

const COLOR_TEMA: Record<TemaFondo, string> = {
  rojo: "#c91725",
  verde: "#3f6b4c",
  celeste: "#3a7ca5",
};

/**
 * Fondo fijo detrás de toda la app, con el color de la sección (rojo, verde en
 * Nutrición, celeste en Historial).
 *  - En compu (mouse fino): manchas de color desenfocadas que se mueven
 *    despacio, con grano encima (NoiseField). Quietas con "reducir movimiento".
 *  - En celular/touch: la grilla de puntos estática de siempre, un solo paint
 *    sin animación (ver `.rain-bg` en globals.css).
 * El CSS decide cuál se ve, así no hay salto al hidratar.
 */
export function FondoApp() {
  const pathname = usePathname();
  const tema: TemaFondo = pathname.startsWith("/nutricion")
    ? "verde"
    : pathname.startsWith("/entrenamientos/historial")
      ? "celeste"
      : "rojo";

  return (
    <div
      className={`rain-bg ${tema === "verde" ? "rain-bg-verde" : tema === "celeste" ? "rain-bg-celeste" : ""}`}
      aria-hidden="true"
    >
      <NoiseField
        className="fondo-desktop"
        color={COLOR_TEMA[tema]}
        background="var(--color-night)"
        opacity={0.22}
        scale={1}
        speed={18}
      />
    </div>
  );
}
