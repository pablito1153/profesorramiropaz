/**
 * Modalidad de una cuota. Módulo puro (sin `server-only`): lo usan el servidor
 * (validación y cuentas en lib/finanzas.ts) y la planilla del navegador.
 *
 * Mantener sincronizada con el CHECK de `finanzas_mensualidades.modalidad`
 * (migración `20261201120000_finanzas_modalidad_cuota.sql`). `null` = todavía
 * sin marcar.
 */
export const MODALIDADES = [
  { codigo: "presencial", etiqueta: "Presencial" },
  { codigo: "online", etiqueta: "Online" },
] as const;

export type Modalidad = (typeof MODALIDADES)[number]["codigo"];

export function esModalidad(valor: string): valor is Modalidad {
  return MODALIDADES.some((m) => m.codigo === valor);
}

export function etiquetaModalidad(codigo: Modalidad): string {
  return MODALIDADES.find((m) => m.codigo === codigo)?.etiqueta ?? codigo;
}
