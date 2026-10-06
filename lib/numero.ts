/**
 * Números decimales tipeados por personas. En Argentina se escribe "62,5",
 * pero el teclado numérico del celular o la costumbre también traen "62.5":
 * la app acepta las dos y guarda siempre con punto.
 */

/**
 * Para el `onChange` de un campo decimal: cambia la coma por punto, saca todo
 * lo que no sea dígito o separador y deja un solo separador. No recorta ni
 * valida rangos: se usa mientras la persona todavía está escribiendo, así que
 * "62." y "" tienen que sobrevivir.
 */
export function normalizarDecimal(texto: string): string {
  const limpio = texto.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const primerPunto = limpio.indexOf(".");
  if (primerPunto === -1) return limpio;
  return limpio.slice(0, primerPunto + 1) + limpio.slice(primerPunto + 1).replace(/\./g, "");
}

/**
 * Lee un decimal que puede venir con coma o punto ("62,5", "62.5", " 62 ").
 * `null` si está vacío; `NaN` si no es un número. Sin signo ni notación
 * científica: los kilos, alturas y horas no los usan.
 */
export function leerDecimal(valor: unknown): number | null {
  const texto = String(valor ?? "").trim().replace(",", ".");
  if (!texto) return null;
  return /^(\d+(\.\d*)?|\.\d+)$/.test(texto) ? Number(texto) : Number.NaN;
}
