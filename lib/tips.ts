import { normalizarTexto } from "./texto";

/**
 * Las secciones de Nutrición que tienen tips propios: los generales de
 * Contenido, los de Suplementación y los "Tips para tu objetivo" (cada uno
 * atado a un objetivo por `objetivo_id`). Vive acá y no en
 * lib/nutricion-tips.ts para poder importarlo desde componentes cliente: ese
 * archivo es `server-only`. Los valores son exactamente los del check
 * constraint de la columna `nutricion_tips.seccion`.
 */
export const SECCIONES_TIP = ["contenido", "suplementacion", "objetivo"] as const;

/** Categoría fija de los tips de un objetivo: en esa sección no se agrupan, pero la columna no admite vacío. */
export const CATEGORIA_TIPS_OBJETIVO = "Tips para tu objetivo";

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

/**
 * Búsqueda por palabras clave: cada palabra tiene que aparecer en el título,
 * el contenido o la categoría del tip (en cualquier orden), sin importar
 * tildes ni mayúsculas. Sin palabras devuelve todos.
 */
export function buscarTips<T extends { categoria: string; titulo: string; contenido: string }>(
  tips: T[],
  busqueda: string,
): T[] {
  const palabras = normalizarTexto(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return tips;
  return tips.filter((tip) => {
    const texto = normalizarTexto(`${tip.titulo} ${tip.contenido} ${tip.categoria}`);
    return palabras.every((palabra) => texto.includes(palabra));
  });
}
