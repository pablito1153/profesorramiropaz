import { calcularImc, clasificarImc, OBJETIVO_SUGERIDO_POR_CATEGORIA } from "./imc";

/**
 * Las recetas que Nutrición muestra de entrada: las del objetivo que
 * corresponde al último IMC, en la comida que toca a esta hora.
 */

type ConId = { id: string };
type RecetaRecomendable = { objetivos: ConId[]; categorias: ConId[] };

/** Desde qué hora ("HH:MM", de Argentina) se propone cada comida. Antes de la primera sigue siendo la cena. */
const COMIDAS_POR_HORA: [desde: string, slug: string][] = [
  ["05:00", "desayuno"],
  ["11:00", "almuerzo"],
  ["15:30", "merienda"],
  ["19:30", "cena"],
];

/** El slug de la comida con la que conviene arrancar a esta hora. La colación no tiene horario: se elige a mano. */
export function comidaDeLaHora(hora: string): string {
  return COMIDAS_POR_HORA.findLast(([desde]) => hora >= desde)?.[1] ?? "cena";
}

/** El objetivo cuyas recetas van con esta medición, o null si no está en el catálogo. */
export function objetivoDeMedicion<O extends { slug: string }>(
  medicion: { pesoKg: number; alturaCm: number },
  objetivos: O[],
): O | null {
  const { categoria } = clasificarImc(calcularImc(medicion.pesoKg, medicion.alturaCm));
  return objetivos.find((o) => o.slug === OBJETIVO_SUGERIDO_POR_CATEGORIA[categoria]) ?? null;
}

export function recetasDe<R extends RecetaRecomendable>(recetas: R[], objetivoId: string, categoriaId: string): R[] {
  return recetas.filter(
    (r) => r.objetivos.some((o) => o.id === objetivoId) && r.categorias.some((c) => c.id === categoriaId),
  );
}

/** "Wok completo · Mantenimiento" → "Wok completo": sobra repetir el objetivo donde ya está dicho. */
export function nombreSinObjetivo(nombre: string, objetivo: string): string {
  const cola = ` · ${objetivo}`;
  return nombre.endsWith(cola) ? nombre.slice(0, -cola.length) : nombre;
}
