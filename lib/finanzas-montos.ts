/**
 * Reglas de montos de Finanzas que también usa el cliente (por eso viven fuera
 * de `lib/finanzas.ts`, que es server-only).
 */

/**
 * Un monto es atípico si es el doble o más, o la mitad o menos, que la cuota
 * anterior del alumno. No bloquea nada: la UI pide confirmación. Sin cuota
 * anterior no hay contra qué comparar.
 */
export function esMontoAtipico(monto: number | null, referencia: number | null): boolean {
  if (monto === null || referencia === null || referencia <= 0 || monto <= 0) return false;
  return monto >= referencia * 2 || monto <= referencia / 2;
}

/**
 * Qué parte de lo cobrado se fue en gastos, en porcentaje entero. Sin cobrado
 * no hay contra qué comparar (null): la pantalla lo dice con palabras. Puede
 * pasar de 100 cuando se gastó más de lo cobrado.
 */
export function porcentajeGastado(cobrado: number, gastado: number): number | null {
  if (cobrado <= 0) return null;
  return Math.round((gastado / cobrado) * 100);
}
