import type { BloquePlanificado } from "@/lib/rutinas";

/**
 * La hora con la que se marca una página o un guardado. Es una función aparte
 * para usarla desde la página (componente de servidor, se ejecuta una vez
 * por pedido), donde la regla de pureza de React no deja llamar a `Date.now`.
 */
export function marcaDeTiempo(): number {
  return Date.now();
}

/**
 * Los días guardados desde el constructor en esta pestaña, con la hora (del
 * servidor) en que se guardaron.
 *
 * Guardar un día ya no vuelve a pedir la página al servidor, así que la
 * `rutina` que bajó con la página queda vieja para ese día. Mientras la
 * pantalla sigue montada alcanza con el estado de `AlumnoDetalle`, pero si el
 * profe se va y vuelve con "Atrás", Next puede reponer la página cacheada de
 * antes de guardar: este registro vive fuera de React (sobrevive al
 * desmontaje) y le gana a toda página generada antes del guardado. Una página
 * generada después ya trae el día guardado de la base, así que ahí no se usa.
 */
const guardados = new Map<string, { bloques: BloquePlanificado[]; guardadoEn: number }>();

export function recordarGuardado(diaId: string, bloques: BloquePlanificado[], guardadoEn: number) {
  guardados.set(diaId, { bloques, guardadoEn });
}

/** Los días guardados después de que se generó la página: pisan lo que trajo. */
export function guardadosPosterioresA(generadoEn: number): Record<string, BloquePlanificado[]> {
  const res: Record<string, BloquePlanificado[]> = {};
  for (const [diaId, g] of guardados) if (g.guardadoEn > generadoEn) res[diaId] = g.bloques;
  return res;
}
