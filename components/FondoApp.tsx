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
 * Fondo fijo detrás de toda la app, en todos los dispositivos: manchas de
 * color desenfocadas que se mueven despacio, con grano encima (NoiseField),
 * del color de la sección (rojo, verde en Nutrición, celeste en Historial).
 * Quietas con "reducir movimiento".
 *
 * En el panel del profe (`/admin`) va un resplandor quieto, sin manchas ni grano: ese fondo es
 * para los alumnos, y en el constructor de rutinas repintarlo encarecía cada
 * tecla (medido: ~128 → ~80 ms por tecla con la CPU frenada x4).
 */
export function FondoApp() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return <div className="rain-bg fondo-admin" aria-hidden="true" />;

  const tema: TemaFondo = pathname.startsWith("/nutricion")
    ? "verde"
    : pathname.startsWith("/entrenamientos/historial")
      ? "celeste"
      : "rojo";

  return (
    <div className="rain-bg" aria-hidden="true">
      <NoiseField
        color={COLOR_TEMA[tema]}
        background="var(--color-night)"
        opacity={0.22}
        scale={1}
        speed={18}
      />
    </div>
  );
}
