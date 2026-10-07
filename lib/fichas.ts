/**
 * Fichas rápidas que el alumno toca bajo el comentario de un ejercicio o de un
 * bloque AMRAP/EMOM al registrar su entrenamiento (una a la vez). Dato de la
 * sesión, permanente: `sesion_ejercicios.ficha` y `sesion_bloques.ficha`
 * (mismo CHECK que `FICHAS`). Ver la parte B del spec de comunicación
 * profe-alumno. Lógica pura: la usan el formulario, el servidor y la bandeja.
 */

export type Ficha = "dolor" | "muy_pesado" | "muy_liviano" | "no_termine";

export const FICHAS: { valor: Ficha; etiqueta: string }[] = [
  { valor: "dolor", etiqueta: "Me dolió" },
  { valor: "muy_pesado", etiqueta: "Muy pesado" },
  { valor: "muy_liviano", etiqueta: "Muy liviano" },
  { valor: "no_termine", etiqueta: "No pude terminar" },
];

/** Nombre del campo del formulario; el id del ejercicio o bloque va después del guion. */
export const CAMPO_FICHA = "ficha";

export function esFicha(valor: unknown): valor is Ficha {
  return FICHAS.some((f) => f.valor === valor);
}

/** Lo que llega de un FormData o de un jsonb: una ficha válida o null (nunca tira error). */
export function leerFicha(valor: unknown): Ficha | null {
  return esFicha(valor) ? valor : null;
}

export function etiquetaFicha(ficha: Ficha): string {
  return FICHAS.find((f) => f.valor === ficha)?.etiqueta ?? ficha;
}

/** Tocar la ficha elegida la quita; tocar otra reemplaza (una a la vez). */
export function alternarFicha(actual: Ficha | null, tocada: Ficha): Ficha | null {
  return actual === tocada ? null : tocada;
}

export type FichaDeEjercicio = { nombre: string; ficha: Ficha };

export function hayDolor(fichas: FichaDeEjercicio[]): boolean {
  return fichas.some((f) => f.ficha === "dolor");
}

/**
 * Aviso sobrio para el profe, en el lenguaje de los ejercicios (nada sobre el
 * cuerpo del alumno): "Reportó una molestia en: Sentadilla búlgara, Remo".
 * Null si ninguna ficha es de dolor.
 */
export function textoMolestia(fichas: FichaDeEjercicio[]): string | null {
  const nombres = fichas.filter((f) => f.ficha === "dolor").map((f) => f.nombre.trim()).filter(Boolean);
  if (nombres.length === 0) return hayDolor(fichas) ? "Reportó una molestia" : null;
  return `Reportó una molestia en: ${nombres.join(", ")}`;
}

/** Las demás fichas, para una línea de contexto: "Muy pesado: Press · No pude terminar: Remo". */
export function textoOtrasFichas(fichas: FichaDeEjercicio[]): string | null {
  const otras = fichas.filter((f) => f.ficha !== "dolor");
  if (otras.length === 0) return null;
  return otras.map((f) => `${etiquetaFicha(f.ficha)}: ${f.nombre.trim()}`).join(" · ");
}

/** Lee la lista `fichas` de los `datos` de una notificación; las viejas (sin lista) dan []. */
export function leerFichasDeDatos(valor: unknown): FichaDeEjercicio[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((item): FichaDeEjercicio[] => {
    if (typeof item !== "object" || item === null) return [];
    const i = item as Record<string, unknown>;
    const ficha = leerFicha(i.ficha);
    return typeof i.nombre === "string" && ficha ? [{ nombre: i.nombre, ficha }] : [];
  });
}

/** Pasa primero (sin cambiar el orden relativo) lo que cumple `conDolor`. */
export function dolorPrimero<T>(items: T[], conDolor: (item: T) => boolean): T[] {
  return [...items.filter(conDolor), ...items.filter((i) => !conDolor(i))];
}
