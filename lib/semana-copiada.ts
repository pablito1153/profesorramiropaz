/**
 * El "portapapeles" de semanas del panel de admin: lo que el profe copió para
 * pegarlo en otra semana, del mismo alumno o de otro. Vive en localStorage
 * para que sobreviva a cambiar de alumno (otra página) y se vea en todas las
 * pestañas abiertas. Sólo guarda referencias (ids de días); la rutina se lee
 * de la base recién al pegar.
 */

export type SemanaCopiada = {
  alumnoId: string;
  alumnoNombre: string;
  numeroSemana: number;
  diaIds: string[];
};

const CLAVE = "rp-admin:semana-copiada";
const EVENTO = "rp-admin:semana-copiada";

/** Lee lo guardado; cualquier cosa rara (versión vieja, editado a mano) cuenta como nada copiado. */
export function parsearSemanaCopiada(crudo: string | null): SemanaCopiada | null {
  if (!crudo) return null;
  try {
    const v = JSON.parse(crudo) as Partial<SemanaCopiada>;
    if (
      typeof v.alumnoId !== "string" ||
      !v.alumnoId ||
      typeof v.alumnoNombre !== "string" ||
      !Number.isInteger(v.numeroSemana) ||
      !Array.isArray(v.diaIds) ||
      v.diaIds.length === 0 ||
      v.diaIds.some((d) => typeof d !== "string" || !d)
    ) {
      return null;
    }
    return { alumnoId: v.alumnoId, alumnoNombre: v.alumnoNombre, numeroSemana: v.numeroSemana as number, diaIds: v.diaIds };
  } catch {
    return null;
  }
}

function leerCrudo(): string | null {
  try {
    return window.localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

export function guardarSemanaCopiada(semana: SemanaCopiada): void {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(semana));
  } catch {
    // Sin almacenamiento (modo privado): el pegado no va a estar disponible.
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function olvidarSemanaCopiada(): void {
  try {
    window.localStorage.removeItem(CLAVE);
  } catch {
    // nada que borrar
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Para `useSyncExternalStore`: avisa cuando cambia en esta pestaña o en otra. */
export function suscribirSemanaCopiada(avisar: () => void): () => void {
  const alCambiarOtraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE) avisar();
  };
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", alCambiarOtraPestana);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", alCambiarOtraPestana);
  };
}

/** La foto cruda (un string estable, para que `useSyncExternalStore` no entre en bucle). */
export function fotoSemanaCopiada(): string | null {
  return leerCrudo();
}
