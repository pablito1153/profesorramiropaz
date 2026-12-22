"use client";

import { usePathname } from "next/navigation";
import { NoiseField } from "@/components/ui/noise-field";

/**
 * Fondo fijo detrás de toda la app, en todos los dispositivos: manchas de
 * color desenfocadas que se mueven despacio, con grano encima (NoiseField),
 * en el rojo de la marca. Quietas con "reducir movimiento". Las secciones del
 * alumno van sobre fondo liso: ahí el color lo pone la portada (components/ritmo).
 *
 * En el panel del profe (`/admin`) va un resplandor quieto, sin manchas ni grano: ese fondo es
 * para los alumnos, y en el constructor de rutinas repintarlo encarecía cada
 * tecla (medido: ~128 → ~80 ms por tecla con la CPU frenada x4).
 */
export function FondoApp() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return <div className="rain-bg fondo-admin" aria-hidden="true" />;

  if (/^\/(entrenamientos|nutricion|demo)(\/|$)/.test(pathname)) return null;

  return (
    <div className="rain-bg" aria-hidden="true">
      <NoiseField
        color="#c91725"
        background="var(--color-night)"
        opacity={0.22}
        scale={1}
        speed={18}
      />
    </div>
  );
}
