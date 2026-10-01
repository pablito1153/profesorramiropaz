/**
 * Formatea un monto en pesos argentinos ("$30.000"). Acepta `null` para
 * mostrar "—" en filas sin monto cargado todavía (ej. una mensualidad sin
 * fila creada). Fija `maximumFractionDigits: 0`: estos montos siempre son
 * enteros, no queremos que `toLocaleString` decida mostrar decimales.
 */
export function formatearPesos(n: number | null): string {
  if (n === null) return "—";
  const signo = n < 0 ? "-" : "";
  return `${signo}$${Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}

/**
 * Versión corta para lugares chicos (las barras de un gráfico): "$950",
 * "$325,5 mil", "$1,3 M". Redondea: para el monto exacto está `formatearPesos`.
 */
export function formatearPesosCorto(n: number): string {
  const signo = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const corto = (valor: number) => valor.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  if (abs >= 1_000_000) return `${signo}$${corto(abs / 1_000_000)} M`;
  if (abs >= 1_000) return `${signo}$${corto(abs / 1_000)} mil`;
  return `${signo}$${abs}`;
}
