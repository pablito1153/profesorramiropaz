/**
 * Inversión en dólares: validación y cuentas. Módulo puro (sin `server-only`):
 * lo usan el servidor (lib/finanzas.ts) y el panel del navegador.
 *
 * Cada compra guarda cuántos dólares se compraron y a qué cotización (pesos
 * por dólar). Todo lo demás —pesos invertidos, cotización promedio, ganancia—
 * se calcula acá, no se guarda.
 */

export const NOTA_USD_MAX = 120;

export type CompraUsd = { usd: number; cotizacion: number; fecha: string };

/**
 * Lee un número escrito a la argentina o a la americana:
 * "1.250,50" y "1250.5" dan lo mismo; "1.250" son mil doscientos cincuenta
 * (punto de miles), no uno con veinticinco. Devuelve `null` si no es un número.
 */
export function parsearDecimal(texto: string): number | null {
  let limpio = texto.trim().replace(/[$\s]|usd/gi, "");
  if (!limpio) return null;
  if (limpio.includes(",")) {
    limpio = limpio.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) {
    limpio = limpio.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

const redondear2 = (n: number) => Math.round(n * 100) / 100;

export type CompraUsdDatos = { usd: number; cotizacion: number; fecha: string; nota: string | null };

type Resultado<T> = { ok: true; data: T } | { ok: false; error: string };

function esFechaISO(texto: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(new Date(`${texto}T00:00:00`).getTime());
}

/** Valida los campos crudos de una compra de dólares (alta o edición). */
export function validarCompraUsd(crudo: {
  usd: string;
  cotizacion: string;
  fecha: string;
  nota: string;
}): Resultado<CompraUsdDatos> {
  const usd = parsearDecimal(crudo.usd);
  if (usd === null || usd <= 0) return { ok: false, error: "Escribí cuántos dólares compraste (un número mayor a 0)." };
  if (usd > 10_000_000) return { ok: false, error: "La cantidad de dólares es demasiado grande." };

  const cotizacion = parsearDecimal(crudo.cotizacion);
  if (cotizacion === null || cotizacion <= 0) {
    return { ok: false, error: "Escribí a qué cotización lo compraste (pesos por dólar, mayor a 0)." };
  }
  if (cotizacion > 1_000_000) return { ok: false, error: "La cotización es demasiado grande." };

  const fecha = crudo.fecha.trim();
  if (!esFechaISO(fecha)) return { ok: false, error: "Elegí la fecha." };

  const nota = crudo.nota.trim();
  if (nota.length > NOTA_USD_MAX) return { ok: false, error: `La nota puede tener hasta ${NOTA_USD_MAX} caracteres.` };

  return { ok: true, data: { usd: redondear2(usd), cotizacion: redondear2(cotizacion), fecha, nota: nota || null } };
}

/** Pesos que costó una compra. */
export function pesosDeCompra(compra: Pick<CompraUsd, "usd" | "cotizacion">): number {
  return Math.round(compra.usd * compra.cotizacion);
}

export type ResumenInversionUsd = {
  compras: number;
  totalUsd: number;
  /** Pesos que costaron todas las compras. */
  invertidoPesos: number;
  /** Cotización promedio ponderada por dólares; null sin compras. */
  cotizacionPromedio: number | null;
  /** Lo que valen hoy esos dólares, con la cotización que se pase; null si no se pasó. */
  valorHoyPesos: number | null;
  /** Valor de hoy menos lo invertido; null si no se pasó cotización. */
  resultadoPesos: number | null;
  /** El resultado como porcentaje de lo invertido; null si no se puede calcular. */
  resultadoPorcentaje: number | null;
};

/** Lo que se lee arriba de la pestaña Dólares. `cotizacionHoy` es lo que escribe el profe, o null. */
export function resumirInversionUsd(compras: CompraUsd[], cotizacionHoy: number | null): ResumenInversionUsd {
  const totalUsd = redondear2(compras.reduce((acc, c) => acc + c.usd, 0));
  const invertidoPesos = compras.reduce((acc, c) => acc + pesosDeCompra(c), 0);
  const hayCotizacion = cotizacionHoy !== null && cotizacionHoy > 0;
  const valorHoyPesos = hayCotizacion ? Math.round(totalUsd * cotizacionHoy) : null;
  const resultadoPesos = valorHoyPesos === null ? null : valorHoyPesos - invertidoPesos;
  return {
    compras: compras.length,
    totalUsd,
    invertidoPesos,
    cotizacionPromedio: totalUsd > 0 ? Math.round((invertidoPesos / totalUsd) * 100) / 100 : null,
    valorHoyPesos,
    resultadoPesos,
    resultadoPorcentaje:
      resultadoPesos !== null && invertidoPesos > 0 ? Math.round((resultadoPesos / invertidoPesos) * 1000) / 10 : null,
  };
}

/** "US$1.250,5": los dólares con coma decimal y sin decimales de más. */
export function formatearUsd(n: number): string {
  const signo = n < 0 ? "-" : "";
  return `${signo}US$${Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
}
