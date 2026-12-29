import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyArgentina, fechaISO } from "./fecha";
import { horariosDelBloque } from "./agenda-antropometria";
import type { DatosPaciente } from "./validacion-paciente";

/**
 * Agenda de antropometrías: los turnos los carga Rami desde /admin/turnos.
 * Todo corre server-side con la service role, detrás de `getAdminActual()`
 * en app/admin/turnos/actions.ts (anon/authenticated no tienen acceso a estas
 * tablas, ver supabase/migrations/20261204120000_agenda_antropometria.sql).
 */

export type EstadoTurno = "disponible" | "reservado" | "cancelado";

export type ClienteAntropometria = {
  id: string;
  nombre: string;
  email: string | null;
  telefono: string;
  dni: string | null;
  /** Su cuenta de la app (fila de `alumnos`), null si no tiene. Solo se completa en listarClientesAntropometria. */
  alumnoId?: string | null;
  /** Fecha/hora del turno más reciente de este cliente (pasado o futuro). Solo se completa en listarClientesAntropometria. */
  ultimoTurno?: { fecha: string; hora: string } | null;
};

export type CobroTurno = { ingresoId: string; monto: number };

export type Turno = {
  id: string;
  fecha: string; // "YYYY-MM-DD"
  hora: string; // "HH:MM"
  estado: EstadoTurno;
  cliente: ClienteAntropometria | null;
  /** Cuándo se copió el recordatorio (null = falta). */
  recordatorioEnviadoEn: string | null;
  /** Ingreso de Finanzas ligado al turno (null = sin cobrar). */
  cobro: CobroTurno | null;
};

const TABLA = "turnos_antropometria";
const CLIENTES_TABLA = "antropometria_clientes";
const INGRESOS_TABLA = "finanzas_ingresos_extra";
const COLUMNAS = `id, fecha, hora, estado, recordatorio_enviado_en, ${CLIENTES_TABLA}(id, nombre, email, telefono, dni), ${INGRESOS_TABLA}(id, monto)`;
const SIN_SUPABASE = "Falta configurar Supabase.";

type Uno<T> = T | T[] | null;

type FilaTurno = {
  id: string;
  fecha: string;
  hora: string;
  estado: EstadoTurno;
  recordatorio_enviado_en: string | null;
  [CLIENTES_TABLA]: Uno<ClienteAntropometria>;
  [INGRESOS_TABLA]: Uno<{ id: string; monto: number }>;
};

function primero<T>(valor: Uno<T>): T | null {
  return Array.isArray(valor) ? (valor[0] ?? null) : valor;
}

/** Normaliza "14:00:00" (Postgres time) a "14:00". */
function horaCorta(hora: string): string {
  return hora.slice(0, 5);
}

function mapearFila(row: FilaTurno): Turno {
  const ingreso = primero(row[INGRESOS_TABLA]);
  return {
    id: row.id,
    fecha: row.fecha,
    hora: horaCorta(row.hora),
    estado: row.estado,
    cliente: primero(row[CLIENTES_TABLA]),
    recordatorioEnviadoEn: row.recordatorio_enviado_en,
    cobro: ingreso ? { ingresoId: ingreso.id, monto: ingreso.monto } : null,
  };
}

function mapearFilas(data: unknown[] | null): Turno[] {
  return (data ?? []).map((row) => mapearFila(row as FilaTurno));
}

/** Fecha de hoy en Argentina (GMT-3), formato YYYY-MM-DD. */
export function hoyISO(): string {
  return fechaISO(hoyArgentina());
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

/** Todos los horarios entre dos fechas (inclusive), libres y reservados. */
export async function getTurnosPorRango(client: SupabaseClient | null, desde: string, hasta: string): Promise<Turno[]> {
  if (!client) return [];
  const { data, error } = await client
    .from(TABLA)
    .select(COLUMNAS)
    .in("estado", ["disponible", "reservado"])
    .gte("fecha", desde)
    .lte("fecha", hasta)
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });
  if (error) throw new Error(error.message);
  return mapearFilas(data);
}

/** Reservados desde hoy (los de hoy que ya pasaron los filtra quien muestra, con la hora de Argentina). */
export async function getProximosReservados(client: SupabaseClient | null): Promise<Turno[]> {
  if (!client) return [];
  const { data, error } = await client
    .from(TABLA)
    .select(COLUMNAS)
    .eq("estado", "reservado")
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });
  if (error) throw new Error(error.message);
  return mapearFilas(data);
}

export async function obtenerTurno(client: SupabaseClient | null, id: string): Promise<Turno | null> {
  if (!client) return null;
  const { data, error } = await client.from(TABLA).select(COLUMNAS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapearFila(data as unknown as FilaTurno) : null;
}

// ---------------------------------------------------------------------------
// Horarios
// ---------------------------------------------------------------------------

/** Genera la misma franja en varios días. Los horarios que ya existen se saltean. Devuelve cuántos se crearon. */
export async function crearTurnosParaDias(
  client: SupabaseClient | null,
  fechas: string[],
  horaInicio: string,
  horaFin: string,
  duracionMin: number,
): Promise<number> {
  if (!client) throw new Error(SIN_SUPABASE);
  const horarios = horariosDelBloque(horaInicio, horaFin, duracionMin);
  const filas = fechas.flatMap((fecha) => horarios.map((hora) => ({ fecha, hora, estado: "disponible" })));
  if (filas.length === 0) return 0;
  const { data, error } = await client
    .from(TABLA)
    .upsert(filas, { onConflict: "fecha,hora", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** Un horario suelto (para un paciente que acordó una hora fuera de la grilla). */
export async function agregarHorario(client: SupabaseClient | null, fecha: string, hora: string): Promise<"ok" | "existe"> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { error } = await client.from(TABLA).insert({ fecha, hora, estado: "disponible" });
  if (error?.code === "23505") return "existe";
  if (error) throw new Error(error.message);
  return "ok";
}

/** Quita un horario libre. Los reservados no se tocan. */
export async function quitarHorario(client: SupabaseClient | null, id: string): Promise<boolean> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { data, error } = await client.from(TABLA).delete().eq("id", id).eq("estado", "disponible").select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Quita todos los horarios libres de un día. Devuelve cuántos. */
export async function eliminarTurnosDia(client: SupabaseClient | null, fecha: string): Promise<number> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { data, error } = await client.from(TABLA).delete().eq("fecha", fecha).eq("estado", "disponible").select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

// ---------------------------------------------------------------------------
// Turnos reservados
// ---------------------------------------------------------------------------

/** Anota a un paciente en un horario libre. false = el horario ya no estaba libre. */
export async function asignarTurno(client: SupabaseClient | null, turnoId: string, clienteId: string): Promise<boolean> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { data, error } = await client
    .from(TABLA)
    .update({ estado: "reservado", cliente_id: clienteId, recordatorio_enviado_en: null })
    .eq("id", turnoId)
    .eq("estado", "disponible")
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Cambia el paciente de un turno reservado. El recordatorio copiado ya no sirve; el cobro se queda. */
export async function cambiarPaciente(client: SupabaseClient | null, turnoId: string, clienteId: string): Promise<boolean> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { data, error } = await client
    .from(TABLA)
    .update({ cliente_id: clienteId, recordatorio_enviado_en: null })
    .eq("id", turnoId)
    .eq("estado", "reservado")
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Cancela un turno reservado: borra su cobro (si había) y el horario vuelve a quedar libre. */
export async function liberarTurno(client: SupabaseClient | null, id: string): Promise<boolean> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { error: errorCobro } = await client.from(INGRESOS_TABLA).delete().eq("turno_id", id);
  if (errorCobro) throw new Error(errorCobro.message);
  const { data, error } = await client
    .from(TABLA)
    .update({ estado: "disponible", cliente_id: null, recordatorio_enviado_en: null })
    .eq("id", id)
    .eq("estado", "reservado")
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/** Mueve un turno reservado a un horario libre (atómico, el cobro viaja con él). */
export async function moverTurno(client: SupabaseClient | null, origenId: string, destinoId: string): Promise<boolean> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { data, error } = await client.rpc("mover_turno_antropometria", { p_origen: origenId, p_destino: destinoId });
  if (error) throw new Error(error.message);
  return data === true;
}

export async function marcarRecordatorio(client: SupabaseClient | null, id: string, enviado: boolean): Promise<void> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { error } = await client
    .from(TABLA)
    .update({ recordatorio_enviado_en: enviado ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("estado", "reservado");
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Cobro (ingreso de antropometrías en Finanzas)
// ---------------------------------------------------------------------------

/**
 * Lo que pagó este paciente la última vez que se le cobró un turno, o null si
 * nunca se le cobró uno (ver `montoInicialCobro`).
 */
export async function ultimoMontoDelPaciente(client: SupabaseClient | null, clienteId: string): Promise<number | null> {
  if (!client) return null;
  const { data, error } = await client
    .from(TABLA)
    .select(`fecha, hora, ${INGRESOS_TABLA}!inner(monto)`)
    .eq("cliente_id", clienteId)
    .order("fecha", { ascending: false })
    .order("hora", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const ingresos = data?.[INGRESOS_TABLA] as { monto: number } | { monto: number }[] | undefined;
  const ingreso = Array.isArray(ingresos) ? ingresos[0] : ingresos;
  return ingreso?.monto ?? null;
}

export async function cobrarTurno(
  client: SupabaseClient | null,
  p: { turnoId: string; monto: number; adminId: string },
): Promise<{ ok: true } | { error: string }> {
  if (!client) return { error: SIN_SUPABASE };
  const turno = await obtenerTurno(client, p.turnoId);
  if (!turno || turno.estado !== "reservado") return { error: "Ese turno ya no está reservado." };
  const { error } = await client.from(INGRESOS_TABLA).insert({
    admin_id: p.adminId,
    concepto: "antropometria",
    descripcion: null,
    cantidad: 1,
    monto: p.monto,
    fecha: turno.fecha,
    turno_id: turno.id,
  });
  if (error?.code === "23505") return { error: "Ese turno ya está cobrado." };
  if (error) return { error: "No se pudo registrar el cobro." };
  return { ok: true };
}

export async function deshacerCobro(client: SupabaseClient | null, turnoId: string): Promise<boolean> {
  if (!client) throw new Error(SIN_SUPABASE);
  const { data, error } = await client.from(INGRESOS_TABLA).delete().eq("turno_id", turnoId).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

const ERROR_DNI_REPETIDO = "Ya hay un cliente con ese DNI.";

export async function crearClienteAntropometria(
  client: SupabaseClient | null,
  datos: DatosPaciente,
): Promise<{ id: string } | { error: string }> {
  if (!client) return { error: SIN_SUPABASE };
  const { data, error } = await client.from(CLIENTES_TABLA).insert(datos).select("id").single();
  if (error?.code === "23505") return { error: ERROR_DNI_REPETIDO };
  if (error || !data) return { error: "No se pudo guardar el paciente." };
  return { id: data.id };
}

export async function actualizarClienteAntropometria(
  client: SupabaseClient | null,
  id: string,
  datos: DatosPaciente,
): Promise<{ ok: true } | { error: string }> {
  if (!client) return { error: SIN_SUPABASE };
  const { data, error } = await client.from(CLIENTES_TABLA).update(datos).eq("id", id).select("id");
  if (error?.code === "23505") return { error: ERROR_DNI_REPETIDO };
  if (error) return { error: "No se pudo guardar el paciente." };
  if (!data || data.length === 0) return { error: "No se encontró el paciente." };
  return { ok: true };
}

/**
 * Todos los clientes de antropometría, cada uno con la fecha/hora de su turno
 * más reciente (pasado o futuro) para dar contexto en el panel.
 */
export async function listarClientesAntropometria(client: SupabaseClient | null): Promise<ClienteAntropometria[]> {
  if (!client) return [];

  const [{ data: clientes, error: errorClientes }, { data: turnos, error: errorTurnos }] = await Promise.all([
    client.from(CLIENTES_TABLA).select("id, nombre, email, telefono, dni, alumno_id").order("nombre", { ascending: true }),
    client
      .from(TABLA)
      .select("cliente_id, fecha, hora")
      .not("cliente_id", "is", null)
      .order("fecha", { ascending: false })
      .order("hora", { ascending: false }),
  ]);

  if (errorClientes) throw new Error(errorClientes.message);
  if (errorTurnos) throw new Error(errorTurnos.message);

  // Ordenados desc por fecha/hora: la primera aparición de cada cliente_id
  // ya es su turno más reciente.
  const ultimoPorCliente = new Map<string, { fecha: string; hora: string }>();
  for (const t of turnos ?? []) {
    if (!t.cliente_id || ultimoPorCliente.has(t.cliente_id)) continue;
    ultimoPorCliente.set(t.cliente_id, { fecha: t.fecha, hora: horaCorta(t.hora) });
  }

  return (clientes ?? []).map(({ alumno_id, ...c }) => ({ ...c, alumnoId: alumno_id, ultimoTurno: ultimoPorCliente.get(c.id) ?? null }));
}

// ---------------------------------------------------------------------------
// Helpers de presentación
// ---------------------------------------------------------------------------

export const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Partes legibles de una fecha "YYYY-MM-DD" (sin problemas de timezone). */
export function partesFecha(fecha: string) {
  const [y, m, d] = fecha.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return { diaSemana: DIAS_SEMANA[date.getDay()], diaNumero: d, mes: MESES[m - 1] };
}

/** "Lun 15 Jul" */
export function fechaLegible(fecha: string): string {
  const { diaSemana, diaNumero, mes } = partesFecha(fecha);
  return `${diaSemana} ${diaNumero} ${mes}`;
}
