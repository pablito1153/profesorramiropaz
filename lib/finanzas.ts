import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "./supabase/admin";
import { hoyArgentina, MESES } from "./fecha";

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
 *
 * Un mismo alumno puede tener dos filas de mensualidad "pagado" cayendo en
 * el mismo mes calendario (ej. archivó un período y arrancó otro dentro del
 * mismo mes): `mensualidades` suma TODAS esas filas a propósito, tratando
 * cada una como un cobro real — dos pagos reales en un mes son legítimos
 * (ej. un alumno que reinició a mitad de mes). Lo que sí puede pasar en ese
 * caso es que `pagados.length` supere a `alumnosRegularesCount` (un alumno
 * cuenta una sola vez como "regular" pero puede tener 2+ filas "pagado" ese
 * mes) — por eso `pendientes` se acota con `Math.max(0, …)`: nunca puede ser
 * negativo aunque haya más filas pagadas que alumnos regulares.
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
    pendientes: Math.max(0, alumnosRegularesCount - pagados.length),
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

/** La clave de mes calendario ("YYYY-MM") a partir de año y mes sueltos. */
export function claveMes(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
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
  const clave = claveMes(anio, mes);
  return ((data ?? []) as MensualidadRow[])
    .filter((row) => claveMesFinanzas(row.periodo_inicio) === clave)
    .map(mapearMensualidad);
}

export type IngresoExtra = {
  id: string;
  adminId: string;
  concepto: "antropometria" | "otro";
  descripcion: string | null;
  cantidad: number | null;
  monto: number;
  fecha: string;
};

type IngresoExtraRow = {
  id: string;
  admin_id: string;
  concepto: "antropometria" | "otro";
  descripcion: string | null;
  cantidad: number | null;
  monto: number;
  fecha: string;
};

function mapearIngresoExtra(row: IngresoExtraRow): IngresoExtra {
  return {
    id: row.id,
    adminId: row.admin_id,
    concepto: row.concepto,
    descripcion: row.descripcion,
    cantidad: row.cantidad,
    monto: row.monto,
    fecha: row.fecha,
  };
}

/** Registra un ingreso de antropometrías (agregado del día) u otro ingreso. Cada envío es una fila nueva: no hay upsert acá, no hay clave natural de unicidad. */
export async function registrarIngresoExtra(
  params: {
    adminId: string;
    concepto: "antropometria" | "otro";
    descripcion: string | null;
    cantidad: number | null;
    monto: number;
    fecha: string;
  },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<{ ok: true } | { error: string }> {
  if (!cliente) return { error: "Falta configurar Supabase." };
  const { error } = await cliente.from("finanzas_ingresos_extra").insert({
    admin_id: params.adminId,
    concepto: params.concepto,
    descripcion: params.descripcion,
    cantidad: params.cantidad,
    monto: params.monto,
    fecha: params.fecha,
  });
  if (error) return { error: "No se pudo registrar el ingreso." };
  return { ok: true };
}

/** Ingresos extra (antropometrías + otros) de un admin cuya fecha cae en ese mes calendario. */
export async function listarIngresosExtraDelMes(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<IngresoExtra[]> {
  if (!cliente) return [];
  const { data } = await cliente.from("finanzas_ingresos_extra").select("*").eq("admin_id", adminId);
  const clave = claveMes(anio, mes);
  return ((data ?? []) as IngresoExtraRow[])
    .filter((row) => claveMesFinanzas(row.fecha) === clave)
    .map(mapearIngresoExtra);
}

type AlumnoRegularRow = {
  activo: boolean;
  es_prueba: boolean;
  periodo_inicio: string | null;
};

/**
 * Cantidad de alumnos regulares (activo, sin prueba, con período) cuyo
 * periodo_inicio cae en ese mes. No depende de admin_id: los alumnos son
 * compartidos por todos los admins, como el resto del panel.
 */
export async function contarAlumnosRegularesDelMes(
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<number> {
  if (!cliente) return 0;
  const { data } = await cliente.from("alumnos").select("activo, es_prueba, periodo_inicio");
  const clave = claveMes(anio, mes);
  return ((data ?? []) as AlumnoRegularRow[]).filter(
    (a) => a.activo && !a.es_prueba && a.periodo_inicio !== null && claveMesFinanzas(a.periodo_inicio) === clave,
  ).length;
}

export type FilaPago = {
  alumnoId: string;
  nombre: string;
  periodoInicio: string;
  monto: number | null;
  estadoPago: EstadoPago;
};

type AlumnoRegularConNombreRow = {
  id: string;
  nombre: string;
  activo: boolean;
  es_prueba: boolean;
  periodo_inicio: string | null;
};

/** El estado de pagos del mes: un alumno regular por fila, con su mensualidad (o "pendiente" sin monto si todavía no tiene fila). */
export async function listarEstadoDePagos(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<FilaPago[]> {
  if (!cliente) return [];
  const clave = claveMes(anio, mes);

  const [{ data: alumnosData }, mensualidades] = await Promise.all([
    cliente.from("alumnos").select("id, nombre, activo, es_prueba, periodo_inicio"),
    listarMensualidadesDelMes(adminId, anio, mes, cliente),
  ]);

  // Clave compuesta alumno+periodo_inicio, no solo alumnoId: si el mismo
  // alumno tiene dos filas de mensualidad con periodo_inicio distinto cayendo
  // en este mismo mes calendario (ej. archivó un período y arrancó otro
  // dentro del mismo mes), el Map por alumnoId se queda con una fila
  // arbitraria — que puede no ser la del período VIGENTE del alumno, mientras
  // que el botón de alternar siempre escribe sobre `a.periodo_inicio`
  // (el vigente). Con la clave compuesta, cada alumno solo puede matchear la
  // fila de SU período actual.
  const porAlumnoYPeriodo = new Map(mensualidades.map((m) => [`${m.alumnoId}:${m.periodoInicio}`, m]));

  return ((alumnosData ?? []) as AlumnoRegularConNombreRow[])
    .filter((a) => a.activo && !a.es_prueba && a.periodo_inicio !== null && claveMesFinanzas(a.periodo_inicio) === clave)
    .map((a) => {
      const mensualidad = porAlumnoYPeriodo.get(`${a.id}:${a.periodo_inicio}`);
      return {
        alumnoId: a.id,
        nombre: a.nombre,
        periodoInicio: a.periodo_inicio as string,
        monto: mensualidad?.monto ?? null,
        estadoPago: mensualidad?.estadoPago ?? "pendiente",
      };
    });
}

/** Cambia (o crea) el estado de pago de la mensualidad vigente de un alumno, sin pisar el monto si ya existía. */
export async function cambiarEstadoPago(
  params: { adminId: string; alumnoId: string; periodoInicio: string; estadoPago: EstadoPago },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<{ ok: true } | { error: string }> {
  if (!cliente) return { error: "Falta configurar Supabase." };
  const { data } = await cliente
    .from("finanzas_mensualidades")
    .select("monto")
    .eq("admin_id", params.adminId)
    .eq("alumno_id", params.alumnoId)
    .eq("periodo_inicio", params.periodoInicio);
  const montoExistente = ((data ?? []) as { monto: number | null }[])[0]?.monto ?? null;

  return upsertMensualidad(
    { adminId: params.adminId, alumnoId: params.alumnoId, periodoInicio: params.periodoInicio, monto: montoExistente, estadoPago: params.estadoPago },
    cliente,
  );
}

/** Las N claves de mes ("YYYY-MM") terminando en el mes de `hoy`, de la más vieja a la más nueva. Mismo criterio que `ultimosMeses` de `lib/estadisticas.ts`. */
export function ultimosMesesClaves(hoy: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - (n - 1 - i), 1);
    return claveMes(d.getFullYear(), d.getMonth() + 1);
  });
}

export type PuntoFinanciero = {
  mes: string;
  ingresosTotales: number;
  mensualidades: number;
  antropometrias: number;
  otros: number;
  antropometriasRealizadas: number;
};

/**
 * Agrupa mensualidades e ingresos extra por mes calendario, para los
 * gráficos de tendencia. Reutiliza `calcularResumen` por mes (con
 * `alumnosRegularesCount: 0`, ya que el historial no necesita alumnos
 * regulares/pagados/pendientes — eso solo tiene sentido para el mes
 * vigente, no para una tendencia histórica).
 */
export function calcularHistorialFinanciero(
  mensualidades: (MensualidadCalculo & { periodoInicio: string })[],
  ingresos: (IngresoExtraCalculo & { fecha: string })[],
  claves: string[],
): PuntoFinanciero[] {
  return claves.map((clave) => {
    const mensualidadesDelMes = mensualidades.filter((m) => claveMesFinanzas(m.periodoInicio) === clave);
    const ingresosDelMes = ingresos.filter((i) => claveMesFinanzas(i.fecha) === clave);
    const numeros = calcularResumen(mensualidadesDelMes, ingresosDelMes, 0);
    const [, mes] = clave.split("-").map(Number);
    return {
      mes: MESES[mes - 1].slice(0, 3),
      ingresosTotales: numeros.ingresosTotales,
      mensualidades: numeros.mensualidades,
      antropometrias: numeros.antropometrias,
      otros: numeros.otros,
      antropometriasRealizadas: numeros.antropometriasRealizadas,
    };
  });
}

/** El historial financiero de un admin de los últimos `meses` meses (incluyendo el actual), para los gráficos de tendencia. */
export async function obtenerHistorialFinanciero(
  adminId: string,
  meses: number = 6,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<PuntoFinanciero[]> {
  if (!cliente) return [];
  const claves = ultimosMesesClaves(hoyArgentina(), meses);

  const [{ data: mensualidadesData }, { data: ingresosData }] = await Promise.all([
    cliente.from("finanzas_mensualidades").select("*").eq("admin_id", adminId),
    cliente.from("finanzas_ingresos_extra").select("*").eq("admin_id", adminId),
  ]);

  const mensualidades = ((mensualidadesData ?? []) as MensualidadRow[]).map(mapearMensualidad);
  const ingresos = ((ingresosData ?? []) as IngresoExtraRow[]).map(mapearIngresoExtra);

  return calcularHistorialFinanciero(mensualidades, ingresos, claves);
}

export type ResumenFinanciero = ResumenNumeros & { anio: number; mes: number };

/** El resumen financiero completo de un admin para un mes dado. */
export async function obtenerResumenFinanciero(
  adminId: string,
  anio: number,
  mes: number,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResumenFinanciero> {
  const [mensualidades, ingresos, alumnosRegulares] = await Promise.all([
    listarMensualidadesDelMes(adminId, anio, mes, cliente),
    listarIngresosExtraDelMes(adminId, anio, mes, cliente),
    contarAlumnosRegularesDelMes(anio, mes, cliente),
  ]);
  const numeros = calcularResumen(mensualidades, ingresos, alumnosRegulares);
  return { ...numeros, anio, mes };
}
