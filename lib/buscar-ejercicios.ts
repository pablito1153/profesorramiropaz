import { normalizarTexto } from "./texto";

export type EjercicioBuscable = { id: string; nombre: string; categoria: string | null; favorito: boolean };

/**
 * Tope de resultados que se renderizan. No es cosmético: cada fila del cajón
 * registra un sensor de arrastre, y cientos de sensores vivos degradan el
 * gesto justo cuando tiene que sentirse fluido.
 */
export const LIMITE_RESULTADOS = 40;

/**
 * Cuanto más chico el puntaje, mejor el resultado:
 * 0 nombre idéntico a la búsqueda
 * 1 nombre empieza con la búsqueda completa
 * 2 alguna palabra del nombre empieza con una palabra buscada (y están todas)
 * 3 el nombre contiene la búsqueda completa en cualquier posición
 * 4 el nombre contiene todas las palabras buscadas, sueltas
 * 5 sólo matchea por categoría, no por el nombre
 */
function puntuarCoincidencia(nombreNorm: string, qNorm: string, palabras: string[]): number {
  if (nombreNorm === qNorm) return 0;
  if (nombreNorm.startsWith(qNorm)) return 1;

  const nombrePalabras = nombreNorm.split(/\s+/).filter(Boolean);
  const todasEnNombre = palabras.every((p) => nombreNorm.includes(p));
  const algunaPalabraEmpieza = nombrePalabras.some((palabraNombre) =>
    palabras.some((p) => palabraNombre.startsWith(p)),
  );
  if (todasEnNombre && algunaPalabraEmpieza) return 2;
  if (nombreNorm.includes(qNorm)) return 3;
  if (todasEnNombre) return 4;

  return 5; // sólo matchea por categoría
}

export type ResultadoBusqueda<T> = {
  /** Ya recortados a `LIMITE_RESULTADOS`. */
  items: T[];
  /** Cuántos matchearon en total, antes de recortar. */
  total: number;
};

/** Filtra y ordena el catálogo por relevancia. Todo en el cliente, sin ida al servidor. */
export function buscarEjercicios<T extends EjercicioBuscable>(
  ejercicios: T[],
  query: string,
  limite = LIMITE_RESULTADOS,
): ResultadoBusqueda<T> {
  const qNorm = normalizarTexto(query.trim());
  const palabras = qNorm.split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return { items: [], total: 0 };

  const encontrados = ejercicios
    .map((ej) => {
      const nombreNorm = normalizarTexto(ej.nombre);
      const categoriaNorm = normalizarTexto(ej.categoria ?? "");
      const texto = `${nombreNorm} ${categoriaNorm}`;
      if (!palabras.every((p) => texto.includes(p))) return null;

      const puntaje = puntuarCoincidencia(nombreNorm, qNorm, palabras);
      const posicion = nombreNorm.indexOf(qNorm);
      return { ej, puntaje, posicion: posicion === -1 ? nombreNorm.length : posicion };
    })
    .filter((x): x is { ej: T; puntaje: number; posicion: number } => x !== null)
    .sort((a, b) => a.puntaje - b.puntaje || a.posicion - b.posicion || a.ej.nombre.localeCompare(b.ej.nombre));

  return { items: encontrados.slice(0, limite).map((x) => x.ej), total: encontrados.length };
}

/** Resalta el tramo que coincide con la búsqueda dentro del nombre. */
export function partirPorCoincidencia(
  nombre: string,
  query: string,
): { antes: string; medio: string; despues: string } {
  const q = query.trim();
  if (!q) return { antes: nombre, medio: "", despues: "" };
  const idx = nombre.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return { antes: nombre, medio: "", despues: "" };
  return {
    antes: nombre.slice(0, idx),
    medio: nombre.slice(idx, idx + q.length),
    despues: nombre.slice(idx + q.length),
  };
}
