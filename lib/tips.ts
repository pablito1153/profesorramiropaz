/**
 * Las dos secciones de Nutrición que tienen tips propios. Vive acá y no en
 * lib/nutricion-tips.ts para poder importarlo desde componentes cliente: ese
 * archivo es `server-only`. Los valores son exactamente los del check
 * constraint de la columna `nutricion_tips.seccion`.
 */
export const SECCIONES_TIP = ["contenido", "suplementacion"] as const;

export type SeccionTip = (typeof SECCIONES_TIP)[number];

/** Valida lo que llega de un FormData o de un query string antes de tocar la base. */
export function esSeccionTip(valor: unknown): valor is SeccionTip {
  return typeof valor === "string" && (SECCIONES_TIP as readonly string[]).includes(valor);
}

/**
 * Agrupa tips por `categoria` preservando el orden de aparición: la lista de
 * entrada ya viene ordenada por `orden` (ver `listarTipsPublicados` en
 * lib/nutricion-tips.ts), así que la primera vez que aparece cada categoría
 * define su posición entre los grupos, sin necesitar una tabla de
 * categorías aparte.
 */
export function agruparTipsPorCategoria<T extends { categoria: string }>(
  tips: T[],
): { categoria: string; tips: T[] }[] {
  const grupos: { categoria: string; tips: T[] }[] = [];
  const indice = new Map<string, { categoria: string; tips: T[] }>();

  for (const tip of tips) {
    let grupo = indice.get(tip.categoria);
    if (!grupo) {
      grupo = { categoria: tip.categoria, tips: [] };
      indice.set(tip.categoria, grupo);
      grupos.push(grupo);
    }
    grupo.tips.push(tip);
  }

  return grupos;
}
