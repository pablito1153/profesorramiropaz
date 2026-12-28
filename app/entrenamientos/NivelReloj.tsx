import type { TonoReloj } from "@/lib/reloj-visual";

/**
 * El fondo de los relojes a pantalla completa: un nivel de color que baja con el
 * tiempo. `progreso` es lo que queda, de 1 (lleno) a 0. Va dentro de un
 * contenedor `relative overflow-hidden`.
 */
export function NivelReloj({ progreso, tono }: { progreso: number; tono: TonoReloj }) {
  return (
    <span
      aria-hidden="true"
      data-tono={tono}
      className="nivel pointer-events-none"
      style={{ transform: `translate3d(0, ${((1 - Math.min(1, Math.max(0, progreso))) * 100).toFixed(2)}%, 0)` }}
    />
  );
}
