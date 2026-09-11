import "server-only";

export type EstadoPago = "pendiente" | "pagado";

export type MensualidadCalculo = {
  monto: number | null;
  estadoPago: EstadoPago;
};

export type IngresoExtraCalculo = {
  concepto: "antropometria" | "otro";
  monto: number;
  cantidad: number | null;
};

export type ResumenNumeros = {
  ingresosTotales: number;
  mensualidades: number;
  antropometrias: number;
  otros: number;
  alumnosRegulares: number;
  pagados: number;
  pendientes: number;
  antropometriasRealizadas: number;
};

/**
 * Cálculo puro del resumen mensual. `alumnosRegularesCount` es el total de
 * alumnos regulares del mes (no solo los que ya tienen fila de mensualidad):
 * un alumno regular sin fila todavía cuenta como pendiente, tal como pide el
 * spec — por eso `pendientes` sale de restar sobre ese total y no de contar
 * filas con estado_pago = 'pendiente'.
 */
export function calcularResumen(
  mensualidadesDelMes: MensualidadCalculo[],
  ingresosDelMes: IngresoExtraCalculo[],
  alumnosRegularesCount: number,
): ResumenNumeros {
  const pagados = mensualidadesDelMes.filter((m) => m.estadoPago === "pagado");
  const mensualidades = pagados.reduce((acc, m) => acc + (m.monto ?? 0), 0);

  const antropometriaRows = ingresosDelMes.filter((i) => i.concepto === "antropometria");
  const antropometrias = antropometriaRows.reduce((acc, i) => acc + i.monto, 0);
  const antropometriasRealizadas = antropometriaRows.reduce((acc, i) => acc + (i.cantidad ?? 0), 0);

  const otros = ingresosDelMes.filter((i) => i.concepto === "otro").reduce((acc, i) => acc + i.monto, 0);

  return {
    ingresosTotales: mensualidades + antropometrias + otros,
    mensualidades,
    antropometrias,
    otros,
    alumnosRegulares: alumnosRegularesCount,
    pagados: pagados.length,
    pendientes: alumnosRegularesCount - pagados.length,
    antropometriasRealizadas,
  };
}

export type AjusteMensualidad =
  | { accion: "sin-cambio" }
  | { accion: "mover"; nuevoPeriodoInicio: string }
  | { accion: "borrar" };

/**
 * Qué hacerle a la fila de `finanzas_mensualidades` vigente de un alumno
 * cuando se edita (no se archiva) su período. Nunca toca una mensualidad ya
 * archivada: solo decide sobre la transición de un `periodo_inicio` vigente
 * al siguiente.
 */
export function calcularAjusteMensualidad(
  periodoInicioAnterior: string | null,
  periodoInicioNuevo: string | null,
): AjusteMensualidad {
  if (periodoInicioAnterior === periodoInicioNuevo) return { accion: "sin-cambio" };
  if (!periodoInicioNuevo) return { accion: "borrar" };
  return { accion: "mover", nuevoPeriodoInicio: periodoInicioNuevo };
}

/** El mes calendario ("YYYY-MM") de una fecha "YYYY-MM-DD". */
export function claveMesFinanzas(fecha: string): string {
  return fecha.slice(0, 7);
}
