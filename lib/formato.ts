/**
 * Formatea un monto en pesos argentinos ("$30.000"). Acepta `null` para
 * mostrar "—" en filas sin monto cargado todavía (ej. una mensualidad sin
 * fila creada). Fija `maximumFractionDigits: 0`: estos montos siempre son
 * enteros, no queremos que `toLocaleString` decida mostrar decimales.
 */
export function formatearPesos(n: number | null): string {
  if (n === null) return "—";
  return `$${n.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}
