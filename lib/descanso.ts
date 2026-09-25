/**
 * Descanso entre series. El profe puede fijarlo por ejercicio
 * (`rutina_ejercicios.descanso_segundos`); si no lo toca queda en null y vale
 * el de siempre. Los límites son los mismos que el CHECK de la base.
 */
export const DESCANSO_POR_DEFECTO = 90;
export const DESCANSO_MIN = 15;
export const DESCANSO_MAX = 600;
export const PASO_DESCANSO = 15;

/** Los segundos que dura el descanso de un ejercicio. */
export function descansoEfectivo(descansoSegundos: number | null | undefined): number {
  return descansoSegundos ?? DESCANSO_POR_DEFECTO;
}

/**
 * El descanso después de tocar − (-1) o + (+1) en el admin: de a 15 s, dentro
 * de los límites. Si cae justo en el de siempre se guarda null, así "volver a
 * 1:30" no deja un valor fijo que después no siga al default.
 */
export function ajustarDescanso(descansoSegundos: number | null, direccion: 1 | -1): number | null {
  const nuevo = Math.min(DESCANSO_MAX, Math.max(DESCANSO_MIN, descansoEfectivo(descansoSegundos) + direccion * PASO_DESCANSO));
  return nuevo === DESCANSO_POR_DEFECTO ? null : nuevo;
}

/**
 * Lo que llega del cliente en el borrador: `undefined` si no vino (un bundle
 * viejo; el guardado conserva lo que había), `null` = el de siempre, un entero
 * en rango, o "invalido".
 */
export function parsearDescanso(valor: unknown): number | null | undefined | "invalido" {
  if (valor === undefined) return undefined;
  if (valor === null) return null;
  if (typeof valor !== "number" || !Number.isInteger(valor) || valor < DESCANSO_MIN || valor > DESCANSO_MAX) return "invalido";
  return valor;
}
