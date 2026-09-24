import type { SupabaseClient } from "@supabase/supabase-js";
import { isDemo, supabase } from "./supabase";
import { hoyArgentina, fechaISO, esTurnoFuturo } from "./fecha";
import type { DatosCliente } from "./validacion-turno";

export type { DatosCliente };

export type EstadoTurno = "disponible" | "reservado" | "cancelado";

export type ClienteAntropometria = {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  dni: string | null;
  /** Fecha/hora del turno más reciente de este cliente (pasado o futuro). Solo se completa en listarClientesAntropometria. */
  ultimoTurno?: { fecha: string; hora: string } | null;
};

export type Turno = {
  id: string;
  fecha: string; // "YYYY-MM-DD"
  hora: string; // "HH:MM"
  estado: EstadoTurno;
  cliente: ClienteAntropometria | null;
};

const TABLA = "turnos_antropometria";
const CLIENTES_TABLA = "antropometria_clientes";
// El calendario público (rol anon) solo puede ver turnos "disponible", que
// nunca tienen cliente asociado — no hace falta embeber la relación ahí, y
// así esta consulta no depende de que el rol anon pueda leer
// antropometria_clientes (cerrada por RLS, ver migración).
const COLUMNAS_PUBLICAS = "id, fecha, hora, estado";
// Todo lo demás corre con service role y sí necesita los datos del cliente.
const COLUMNAS_ADMIN = `id, fecha, hora, estado, cliente_id, ${CLIENTES_TABLA}(id, nombre, email, telefono, dni)`;

type FilaTurnoAdmin = {
  id: string;
  fecha: string;
  hora: string;
  estado: EstadoTurno;
  [CLIENTES_TABLA]: ClienteAntropometria | ClienteAntropometria[] | null;
};

/** Normaliza "14:00:00" (Postgres time) a "14:00". */
function horaCorta(hora: string): string {
  return hora.slice(0, 5);
}

function mapearFilaAdmin(row: FilaTurnoAdmin): Turno {
  const raw = row[CLIENTES_TABLA];
  const cliente = Array.isArray(raw) ? (raw[0] ?? null) : raw;
  return { id: row.id, fecha: row.fecha, hora: horaCorta(row.hora), estado: row.estado, cliente };
}

/** Fecha de hoy en Argentina (GMT-3), formato YYYY-MM-DD. */
export function hoyISO(): string {
  return fechaISO(hoyArgentina());
}

// ---------------------------------------------------------------------------
// Modo demo: datos en memoria cuando no hay Supabase configurado
// ---------------------------------------------------------------------------

let mockTurnos: Turno[] | null = null;

function seedMock(): Turno[] {
  if (mockTurnos) return mockTurnos;
  mockTurnos = [];
  const horas = ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
  const d = hoyArgentina();
  let diasAgregados = 0;
  while (diasAgregados < 6) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0 || d.getDay() === 6) continue; // saltear fin de semana
    const fecha = fechaISO(d);
    for (const hora of horas) {
      mockTurnos.push({ id: `demo-${fecha}-${hora}`, fecha, hora, estado: "disponible", cliente: null });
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
    .select(COLUMNAS_PUBLICAS)
    .eq("estado", "disponible")
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => ({ id: t.id, fecha: t.fecha, hora: horaCorta(t.hora), estado: t.estado, cliente: null }));
}

/**
 * Busca por DNI un cliente existente o crea uno nuevo.
 *
 * El correo de un cliente existente nunca se cambia desde el formulario
 * público: conocer un DNI no demuestra que quien reserva controle la cuenta.
 * Para reutilizar la identidad, el correo ingresado debe coincidir con el que
 * ya fue verificado mediante los códigos de gestión de turnos.
 */
async function buscarOCrearCliente(client: SupabaseClient, datos: DatosCliente): Promise<string> {
  const { data: existente, error: errorBusqueda } = await client
    .from(CLIENTES_TABLA)
    .select("id, email")
    .eq("dni", datos.dni)
    .maybeSingle();

  if (errorBusqueda) throw new Error(errorBusqueda.message);

  if (existente) {
    if (existente.email.trim().toLowerCase() !== datos.email.trim().toLowerCase()) {
      throw new Error("DATOS_CLIENTE_NO_COINCIDEN");
    }
    return existente.id;
  }

  const { data: creado, error } = await client
    .from(CLIENTES_TABLA)
    .insert({ nombre: datos.nombre, email: datos.email, telefono: datos.telefono, dni: datos.dni })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return creado.id;
}

/** Lo que devuelve una reserva exitosa: la fecha y hora REALES de la fila reservada. */
export type ReservaConfirmada = { fecha: string; hora: string };

/**
 * Reserva un turno de forma atómica: el UPDATE solo aplica si el turno
 * todavía está en estado "disponible". Devuelve null si alguien lo
 * reservó primero. Tira "DNI_DUPLICADO" si ese DNI ya tiene un turno
 * reservado a futuro (un cliente no puede tener dos a la vez).
 *
 * Devuelve fecha y hora leídas de la base (no las que dijo el cliente) para
 * que el mail de confirmación no pueda usarse como vehículo de texto
 * arbitrario: antes esos dos valores viajaban desde el navegador hasta el
 * cuerpo del mail sin pasar por ningún lado.
 *
 * `client` va con la service role (ver app/turnos/actions.ts): la anon key
 * solo puede leer turnos disponibles (RLS), así que esta escritura y la
 * búsqueda previa por DNI tienen que correr server-side.
 */
export async function reservarTurno(
  client: SupabaseClient | null,
  id: string,
  datos: DatosCliente,
): Promise<ReservaConfirmada | null> {
  if (isDemo) {
    await esperar(700);
    const yaTiene = seedMock().some(
      (t) => t.estado === "reservado" && t.cliente?.dni === datos.dni && esTurnoFuturo(t.fecha, t.hora),
    );
    if (yaTiene) throw new Error("DNI_DUPLICADO");
    const turno = seedMock().find((t) => t.id === id);
    if (!turno || turno.estado !== "disponible") return null;
    turno.estado = "reservado";
    turno.cliente = { id: crypto.randomUUID(), ...datos };
    return { fecha: turno.fecha, hora: turno.hora };
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const clienteId = await buscarOCrearCliente(client, datos);

  // "Ya tiene un turno" significa uno que TODAVÍA NO PASÓ. Los turnos viejos
  // se quedan en estado "reservado" para siempre (nadie los cambia cuando la
  // fecha pasa), así que hay que descartarlos por fecha y hora, no sólo por
  // estado. El `gte` por fecha acota la consulta y `esTurnoFuturo` afina el
  // borde del día de hoy.
  const { data: reservas } = await client
    .from(TABLA)
    .select("fecha, hora")
    .eq("estado", "reservado")
    .eq("cliente_id", clienteId)
    .gte("fecha", hoyISO());

  if ((reservas ?? []).some((r) => esTurnoFuturo(r.fecha, horaCorta(r.hora)))) {
    throw new Error("DNI_DUPLICADO");
  }

  const { data, error } = await client
    .from(TABLA)
    .update({ estado: "reservado", cliente_id: clienteId })
    .eq("id", id)
    .eq("estado", "disponible")
    .select("fecha, hora");

  if (error) {
    // Respaldo a nivel base (índice único parcial): si dos reservas del
    // mismo cliente llegan a la vez, el pre-chequeo de arriba puede no alcanzar.
    if (error.code === "23505") throw new Error("DNI_DUPLICADO");
    throw new Error(error.message);
  }

  const fila = (data ?? [])[0];
  return fila ? { fecha: fila.fecha, hora: horaCorta(fila.hora) } : null;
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
    .select(COLUMNAS_ADMIN)
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapearFilaAdmin(row as unknown as FilaTurnoAdmin));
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
    .select(COLUMNAS_ADMIN)
    .gte("fecha", desde)
    .lte("fecha", hasta)
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapearFilaAdmin(row as unknown as FilaTurnoAdmin));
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
      seedMock().push({ id: `demo-${fecha}-${hora}`, fecha, hora, estado: "disponible", cliente: null });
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

/**
 * Vista mínima de un turno para quien lo gestiona desde /turnos/mi-turno.
 * A propósito NO incluye el objeto `cliente`: la persona ya sabe sus propios
 * datos, y mandarlos al navegador era lo que convertía la vieja búsqueda por
 * DNI en una fuente de datos personales enumerable.
 */
export type TurnoPublico = { id: string; fecha: string; hora: string };

/**
 * El turno reservado a futuro de un cliente, buscado por su id interno. Ese
 * id sale siempre de la cookie de sesión verificada (ver lib/turno-sesion.ts),
 * nunca de un parámetro del cliente.
 */
export async function obtenerTurnoDeCliente(
  client: SupabaseClient | null,
  clienteId: string,
): Promise<TurnoPublico | null> {
  if (isDemo) {
    await esperar(400);
    const turno = seedMock().find(
      (t) => t.estado === "reservado" && t.cliente?.id === clienteId && esTurnoFuturo(t.fecha, t.hora),
    );
    return turno ? { id: turno.id, fecha: turno.fecha, hora: turno.hora } : null;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  // Mismo criterio que reservarTurno: sólo cuenta lo que todavía no pasó, así
  // el turno de esta mañana no se muestra como "tu próximo turno".
  const { data, error } = await client
    .from(TABLA)
    .select("id, fecha, hora")
    .eq("estado", "reservado")
    .eq("cliente_id", clienteId)
    .gte("fecha", hoyISO())
    .order("fecha", { ascending: true })
    .order("hora", { ascending: true });

  if (error) throw new Error(error.message);

  const fila = (data ?? []).find((t) => esTurnoFuturo(t.fecha, horaCorta(t.hora)));
  return fila ? { id: fila.id, fecha: fila.fecha, hora: horaCorta(fila.hora) } : null;
}

/**
 * Libera un turno reservado: vuelve a "disponible" y desvincula al
 * cliente. Con `clienteIdEsperado`, solo libera si coincide (la persona
 * cancelando su propio turno, con sesión ya verificada); sin él, lo libera
 * igual (el admin dando de baja una reserva que le avisaron por privado).
 */
export async function liberarTurno(
  client: SupabaseClient | null,
  id: string,
  clienteIdEsperado?: string,
): Promise<boolean> {
  if (isDemo) {
    await esperar(400);
    const turno = seedMock().find((t) => t.id === id);
    if (!turno || turno.estado !== "reservado") return false;
    if (clienteIdEsperado && turno.cliente?.id !== clienteIdEsperado) return false;
    turno.estado = "disponible";
    turno.cliente = null;
    return true;
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  let query = client.from(TABLA).update({ estado: "disponible", cliente_id: null }).eq("id", id).eq("estado", "reservado");

  if (clienteIdEsperado) {
    query = query.eq("cliente_id", clienteIdEsperado);
  }

  const { data, error } = await query.select("id");

  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

/**
 * Reprograma un turno reservado, en modo demo (mock en memoria): equivale
 * a la función SQL `reprogramar_turno` que corre en producción (ver
 * app/turnos/actions.ts), pero contra `mockTurnos` directamente.
 */
export function reprogramarTurnoDemo(
  turnoActualId: string,
  nuevoTurnoId: string,
  clienteId: string,
): { ok: true } | { ok: false; error: string } {
  const actual = seedMock().find((t) => t.id === turnoActualId);
  if (!actual || actual.estado !== "reservado" || actual.cliente?.id !== clienteId) {
    return { ok: false, error: "No pudimos encontrar tu turno actual. Probá de nuevo." };
  }
  const nuevo = seedMock().find((t) => t.id === nuevoTurnoId);
  if (!nuevo || nuevo.estado !== "disponible") {
    return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };
  }
  nuevo.cliente = actual.cliente;
  nuevo.estado = "reservado";
  actual.cliente = null;
  actual.estado = "disponible";
  return { ok: true };
}

/**
 * Todos los clientes de antropometría (identidad persistente entre
 * turnos), cada uno con la fecha/hora de su turno más reciente (pasado o
 * futuro, cualquiera sea su estado actual) para dar contexto en el panel.
 */
export async function listarClientesAntropometria(client: SupabaseClient | null): Promise<ClienteAntropometria[]> {
  if (isDemo) {
    await esperar(300);
    const vistos = new Map<string, ClienteAntropometria>();
    for (const t of seedMock()) {
      if (!t.cliente) continue;
      const previo = vistos.get(t.cliente.id);
      const esMasReciente = !previo?.ultimoTurno || `${t.fecha}${t.hora}` > `${previo.ultimoTurno.fecha}${previo.ultimoTurno.hora}`;
      vistos.set(t.cliente.id, { ...t.cliente, ultimoTurno: esMasReciente ? { fecha: t.fecha, hora: t.hora } : previo!.ultimoTurno });
    }
    return [...vistos.values()];
  }

  if (!client) throw new Error("Falta configurar Supabase.");

  const [{ data: clientes, error: errorClientes }, { data: turnos, error: errorTurnos }] = await Promise.all([
    client.from(CLIENTES_TABLA).select("id, nombre, email, telefono, dni").order("nombre", { ascending: true }),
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

  return (clientes ?? []).map((c) => ({ ...c, ultimoTurno: ultimoPorCliente.get(c.id) ?? null }));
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
