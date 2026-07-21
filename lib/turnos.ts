import type { SupabaseClient } from "@supabase/supabase-js";
import { isDemo, supabase } from "./supabase";

export type EstadoTurno = "disponible" | "reservado" | "cancelado";

export type Turno = {
  id: string;
  fecha: string; // "YYYY-MM-DD"
  hora: string; // "HH:MM"
  estado: EstadoTurno;
  paciente_nombre: string | null;
  paciente_telefono: string | null;
  paciente_email: string | null;
};

const TABLA = "turnos_antropometria";
const COLUMNAS = "id, fecha, hora, estado, paciente_nombre, paciente_telefono, paciente_email";

/** Fecha de hoy en horario local, formato YYYY-MM-DD. */
export function hoyISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/** Normaliza "14:00:00" (Postgres time) a "14:00". */
function horaCorta(hora: string): string {
  return hora.slice(0, 5);
}

// ---------------------------------------------------------------------------
// Modo demo: datos en memoria cuando no hay Supabase configurado
// ---------------------------------------------------------------------------

let mockTurnos: Turno[] | null = null;

function seedMock(): Turno[] {
  if (mockTurnos) return mockTurnos;
  mockTurnos = [];
  const horas = ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
  const d = new Date();
  let diasAgregados = 0;
  while (diasAgregados < 6) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0 || d.getDay() === 6) continue; // saltear fin de semana
    const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate(),
    ).padStart(2, "0")}`;
    for (const hora of horas) {
      mockTurnos.push({
        id: `demo-${fecha}-${hora}`,
        fecha,
        hora,
        estado: "disponible",
        paciente_nombre: null,
        paciente_telefono: null,
        paciente_email: null,
      });
    }
    diasAgregados++;
  }
  return mockTurnos;
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// API pública del módulo
// ---------------------------------------------------------------------------

/** Turnos disponibles desde hoy, ordenados por fecha y hora. */
export async function getTurnosDisponibles(): Promise<Turno[]> {
  if (!supabase) {
    await esperar(400);
    return seedMock().filter((t) => t.estado === "disponible");
  }

  const { data, error } = await supabase
    .from(TABLA)
    .select(COLUMNAS)
    .eq("estado", "disponible")
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({ ...t, hora: horaCorta(t.hora) }));
}

/**
 * Reserva un turno de forma atómica: el UPDATE solo aplica si el turno
 * todavía está en estado "disponible". Devuelve false si alguien lo
 * reservó primero. Tira "TELEFONO_DUPLICADO" si ese teléfono ya tiene un
 * turno reservado a futuro (un paciente no puede tener dos a la vez).
 *
 * `client` va con la service role (ver app/turnos/actions.ts): la anon key
 * solo puede leer turnos disponibles (RLS), así que esta escritura y la
 * búsqueda previa por teléfono tienen que correr server-side.
 */
export async function reservarTurno(
  client: SupabaseClient | null,
  id: string,
  nombre: string,
  telefono: string,
  email: string = "",
): Promise<boolean> {
  if (isDemo) {
    await esperar(700);
    const yaTiene = seedMock().some(
      (t) => t.estado === "reservado" && t.paciente_telefono === telefono,
    );
    if (yaTiene) throw new Error("TELEFONO_DUPLICADO");
    const turno = seedMock().find((t) => t.id === id);
    if (!turno || turno.estado !== "disponible") return false;
    turno.estado = "reservado";
    turno.paciente_nombre = nombre;
    turno.paciente_telefono = telefono;
    turno.paciente_email = email || null;
    return true;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const yaTiene = await buscarTurnoPorTelefono(client, telefono);
  if (yaTiene) throw new Error("TELEFONO_DUPLICADO");

  const { data, error } = await client
    .from(TABLA)
    .update({
      estado: "reservado",
      paciente_nombre: nombre,
      paciente_telefono: telefono,
      paciente_email: email || null,
    })
    .eq("id", id)
    .eq("estado", "disponible")
    .select("id");

  if (error) {
    // Respaldo a nivel base (índice único parcial): si dos reservas con el
    // mismo teléfono llegan a la vez, el pre-chequeo de arriba puede no alcanzar.
    if (error.code === "23505") throw new Error("TELEFONO_DUPLICADO");
    throw new Error(error.message);
  }
  return (data ?? []).length > 0;
}

/** Todos los turnos desde hoy (para el panel de admin). */
export async function getTurnosAdmin(client: SupabaseClient | null): Promise<Turno[]> {
  if (isDemo) {
    await esperar(400);
    return [...seedMock()];
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const { data, error } = await client
    .from(TABLA)
    .select(COLUMNAS)
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({ ...t, hora: horaCorta(t.hora) }));
}

/**
 * Todos los turnos entre dos fechas (inclusive), pasadas o futuras. Para
 * el historial del admin. A diferencia de `getTurnosAdmin`, no está
 * acotado a "desde hoy".
 */
export async function getTurnosPorRango(client: SupabaseClient | null, desde: string, hasta: string): Promise<Turno[]> {
  if (isDemo) {
    await esperar(400);
    return seedMock().filter((t) => t.fecha >= desde && t.fecha <= hasta);
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const { data, error } = await client
    .from(TABLA)
    .select(COLUMNAS)
    .gte("fecha", desde)
    .lte("fecha", hasta)
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({ ...t, hora: horaCorta(t.hora) }));
}

/**
 * Genera un bloque de turnos: desde horaInicio, cada duracionMin minutos,
 * mientras el turno entre completo antes de horaFin. Los slots que ya
 * existen (misma fecha y hora) se ignoran. Devuelve cuántos se crearon.
 */
export async function crearBloqueTurnos(
  client: SupabaseClient | null,
  fecha: string,
  horaInicio: string,
  horaFin: string,
  duracionMin: number,
): Promise<number> {
  const aMinutos = (h: string) => {
    const [hh, mm] = h.split(":").map(Number);
    return hh * 60 + mm;
  };
  const aHora = (min: number) =>
    `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

  const slots: string[] = [];
  for (let t = aMinutos(horaInicio); t + duracionMin <= aMinutos(horaFin); t += duracionMin) {
    slots.push(aHora(t));
  }
  if (slots.length === 0) return 0;

  if (isDemo) {
    await esperar(500);
    const existentes = new Set(
      seedMock()
        .filter((t) => t.fecha === fecha)
        .map((t) => t.hora),
    );
    let creados = 0;
    for (const hora of slots) {
      if (existentes.has(hora)) continue;
      seedMock().push({
        id: `demo-${fecha}-${hora}`,
        fecha,
        hora,
        estado: "disponible",
        paciente_nombre: null,
        paciente_telefono: null,
        paciente_email: null,
      });
      creados++;
    }
    mockTurnos!.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
    return creados;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const { data, error } = await client
    .from(TABLA)
    .upsert(
      slots.map((hora) => ({ fecha, hora, estado: "disponible" })),
      { onConflict: "fecha,hora", ignoreDuplicates: true },
    )
    .select("id");

  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** Genera el mismo bloque horario para varios días a la vez. Devuelve el total creado. */
export async function crearTurnosParaDias(
  client: SupabaseClient | null,
  fechas: string[],
  horaInicio: string,
  horaFin: string,
  duracionMin: number,
): Promise<number> {
  let total = 0;
  for (const fecha of fechas) {
    total += await crearBloqueTurnos(client, fecha, horaInicio, horaFin, duracionMin);
  }
  return total;
}

/**
 * Quita los turnos todavía "disponible" de un día (para deshacer un día
 * cargado por error). Los turnos ya reservados no se tocan.
 */
export async function eliminarTurnosDia(client: SupabaseClient | null, fecha: string): Promise<number> {
  if (isDemo) {
    await esperar(300);
    const antes = seedMock().length;
    mockTurnos = seedMock().filter(
      (t) => !(t.fecha === fecha && t.estado === "disponible"),
    );
    return antes - mockTurnos.length;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const { data, error } = await client
    .from(TABLA)
    .delete()
    .eq("fecha", fecha)
    .eq("estado", "disponible")
    .select("id");

  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/** Busca el turno reservado (a futuro) asociado a un teléfono. Null si no hay ninguno. */
export async function buscarTurnoPorTelefono(client: SupabaseClient | null, telefono: string): Promise<Turno | null> {
  if (isDemo) {
    await esperar(400);
    const turno = seedMock().find(
      (t) =>
        t.estado === "reservado" && t.paciente_telefono === telefono && t.fecha >= hoyISO(),
    );
    return turno ? { ...turno } : null;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const { data, error } = await client
    .from(TABLA)
    .select(COLUMNAS)
    .eq("estado", "reservado")
    .eq("paciente_telefono", telefono)
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ? { ...data, hora: horaCorta(data.hora) } : null;
}

/**
 * Libera un turno reservado: vuelve a "disponible" y borra los datos del
 * paciente. Con `telefonoEsperado`, solo libera si coincide (el paciente
 * cancelando su propio turno); sin él, lo libera igual (el admin dando de
 * baja una reserva que le avisaron por privado).
 */
export async function liberarTurno(client: SupabaseClient | null, id: string, telefonoEsperado?: string): Promise<boolean> {
  if (isDemo) {
    await esperar(400);
    const turno = seedMock().find((t) => t.id === id);
    if (!turno || turno.estado !== "reservado") return false;
    if (telefonoEsperado && turno.paciente_telefono !== telefonoEsperado) return false;
    turno.estado = "disponible";
    turno.paciente_nombre = null;
    turno.paciente_telefono = null;
    turno.paciente_email = null;
    return true;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  let query = client
    .from(TABLA)
    .update({
      estado: "disponible",
      paciente_nombre: null,
      paciente_telefono: null,
      paciente_email: null,
    })
    .eq("id", id)
    .eq("estado", "reservado");

  if (telefonoEsperado) query = query.eq("paciente_telefono", telefonoEsperado);

  const { data, error } = await query.select("id");

  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

// ---------------------------------------------------------------------------
// Helpers de presentación
// ---------------------------------------------------------------------------

export const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DIAS = DIAS_SEMANA;
const MESES = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

/** Partes legibles de una fecha "YYYY-MM-DD" (sin problemas de timezone). */
export function partesFecha(fecha: string) {
  const [y, m, d] = fecha.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return { diaSemana: DIAS[date.getDay()], diaNumero: d, mes: MESES[m - 1] };
}

/** "Lun 15 Jul" */
export function fechaLegible(fecha: string): string {
  const { diaSemana, diaNumero, mes } = partesFecha(fecha);
  return `${diaSemana} ${diaNumero} ${mes}`;
}
