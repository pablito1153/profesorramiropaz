import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "./supabase/admin";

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

/**
 * El subconjunto mínimo de `SupabaseClient` que usa este módulo. Se declara
 * chico a propósito: permite inyectar un fake en memoria en los tests sin
 * implementar toda la interfaz real de supabase-js.
 */
export type ClienteFinanzas = Pick<SupabaseClient, "from">;

export type Mensualidad = {
  id: string;
  adminId: string;
  alumnoId: string;
  periodoInicio: string;
  monto: number | null;
  estadoPago: EstadoPago;
};

type MensualidadRow = {
  id: string;
  admin_id: string;
  alumno_id: string;
  periodo_inicio: string;
  monto: number | null;
  estado_pago: EstadoPago;
};

function mapearMensualidad(row: MensualidadRow): Mensualidad {
  return {
    id: row.id,
    adminId: row.admin_id,
    alumnoId: row.alumno_id,
    periodoInicio: row.periodo_inicio,
    monto: row.monto,
    estadoPago: row.estado_pago,
  };
}

/** Crea o actualiza la mensualidad vigente de un alumno para ese admin+período. Nunca duplica: la clave es (admin_id, alumno_id, periodo_inicio). */
export async function upsertMensualidad(
  params: { adminId: string; alumnoId: string; periodoInicio: string; monto: number | null; estadoPago: EstadoPago },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<{ ok: true } | { error: string }> {
  if (!cliente) return { error: "Falta configurar Supabase." };
  const { error } = await cliente.from("finanzas_mensualidades").upsert(
    {
      admin_id: params.adminId,
      alumno_id: params.alumnoId,
      periodo_inicio: params.periodoInicio,
      monto: params.monto,
      estado_pago: params.estadoPago,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "admin_id,alumno_id,periodo_inicio" },
  );
  if (error) return { error: "No se pudo guardar la mensualidad." };
  return { ok: true };
}

/** Mueve la mensualidad vigente al nuevo periodo_inicio cuando se edita el período sin archivarlo. Nunca alcanza una fila ya archivada (ver invariante en el spec). */
export async function moverMensualidad(
  params: { adminId: string; alumnoId: string; periodoInicioAnterior: string; periodoInicioNuevo: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<{ ok: true } | { error: string }> {
  if (!cliente) return { error: "Falta configurar Supabase." };
  const { error } = await cliente
    .from("finanzas_mensualidades")
    .update({ periodo_inicio: params.periodoInicioNuevo, updated_at: new Date().toISOString() })
    .eq("admin_id", params.adminId)
    .eq("alumno_id", params.alumnoId)
    .eq("periodo_inicio", params.periodoInicioAnterior);
  if (error) return { error: "No se pudo actualizar la mensualidad." };
  return { ok: true };
}

/** Borra la mensualidad vigente cuando el período se limpia por completo (sin periodo_inicio no hay mensualidad que rastrear). */
export async function borrarMensualidad(
  params: { adminId: string; alumnoId: string; periodoInicio: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<{ ok: true } | { error: string }> {
  if (!cliente) return { error: "Falta configurar Supabase." };
  const { error } = await cliente
    .from("finanzas_mensualidades")
    .delete()
    .eq("admin_id", params.adminId)
    .eq("alumno_id", params.alumnoId)
    .eq("periodo_inicio", params.periodoInicio);
  if (error) return { error: "No se pudo borrar la mensualidad." };
  return { ok: true };
}

/** Mensualidades de un admin cuyo periodo_inicio cae en ese mes calendario. */
export async function listarMensualidadesDelMes(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Mensualidad[]> {
  if (!cliente) return [];
  const { data } = await cliente.from("finanzas_mensualidades").select("*").eq("admin_id", adminId);
  const clave = `${anio}-${String(mes).padStart(2, "0")}`;
  return ((data ?? []) as MensualidadRow[])
    .filter((row) => claveMesFinanzas(row.periodo_inicio) === clave)
    .map(mapearMensualidad);
}
