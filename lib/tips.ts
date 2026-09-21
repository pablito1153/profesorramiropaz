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
