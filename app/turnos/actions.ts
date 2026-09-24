"use server";

import { isDemo } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { enviarCancelacionTurno, enviarConfirmacionTurno, enviarReprogramacionTurno } from "@/lib/resend";
import { permitir, permitirPorIp, UNA_HORA } from "@/lib/rate-limit";
import { cerrarSesion, emitirCodigo, getClienteSesion, verificarCodigo } from "@/lib/turno-sesion";
import { dniValido, parsearDatosCliente } from "@/lib/validacion-turno";
import {
  liberarTurno,
  obtenerTurnoDeCliente,
  reprogramarTurnoDemo,
  reservarTurno,
  type TurnoPublico,
} from "@/lib/turnos";

/**
 * Acciones públicas del turnero. Todo lo de acá es alcanzable sin login, así
 * que cada función tiene que asumir que la llaman por fuera de la UI (un
 * Server Action es un endpoint HTTP POST; el navegador no es una barrera).
 *
 * Corren con la service role, que ignora RLS — la RLS de
 * turnos_antropometria y antropometria_clientes solo deja leer turnos
 * disponibles públicamente (ver SUPABASE_SETUP.md). Como no hay nadie más
 * atajando, dos reglas se aplican sin excepción:
 *
 * 1. Ninguna acción de gestión acepta un `cliente_id` ni un `dni` como
 *    parámetro. La identidad sale SIEMPRE de `getClienteSesion()`, que la
 *    resuelve contra la base a partir de una cookie httpOnly emitida recién
 *    después de acertar un código mandado al mail registrado.
 * 2. Todo lo que escribe o manda mails pasa por rate limit.
 *
 * En modo demo (sin Supabase configurado), `supabaseAdmin` es null y las
 * funciones de lib/turnos.ts caen solas al modo mock.
 */

const ERROR_LIMITE = "Probaste demasiadas veces. Esperá un rato e intentá de nuevo.";
const ERROR_SESION = "Tu sesión venció. Buscá tu turno de nuevo.";
const ERROR_CODIGO = "El código no es correcto o ya venció. Pedí uno nuevo.";

export type PedirCodigoState = { ok: true } | { ok: false; error: string };

/**
 * Paso 1 de "gestionar mi turno": manda un código al mail registrado.
 *
 * Devuelve `{ ok: true }` exista o no un turno con ese DNI. Esa
 * indistinguibilidad es el punto: la versión anterior de esto respondía con
 * el nombre, mail y teléfono de la persona, lo que permitía recorrer el
 * espacio de DNIs (chico y adivinable) y cosechar datos personales.
 */
export async function pedirCodigoTurnoAction(dni: string): Promise<PedirCodigoState> {
  const limpio = String(dni ?? "").trim();
  if (!dniValido(limpio)) return { ok: false, error: "Revisá tu DNI." };

  // Dos cupos: por IP frena el barrido masivo desde un lado, y por DNI evita
  // que alguien use varias IPs para bombardear el mail de una persona puntual.
  if (!(await permitirPorIp("turno-codigo", 5, UNA_HORA))) {
    return { ok: false, error: ERROR_LIMITE };
  }
  if (!(await permitir(`turno-codigo:dni:${limpio}`, 5, UNA_HORA))) {
    return { ok: false, error: ERROR_LIMITE };
  }

  await emitirCodigo(limpio);
  return { ok: true };
}

export type VerificarCodigoState = { ok: true } | { ok: false; error: string };

/** Paso 2: valida el código y deja la cookie de sesión lista. */
export async function verificarCodigoTurnoAction(dni: string, codigo: string): Promise<VerificarCodigoState> {
  const dniLimpio = String(dni ?? "").trim();
  const codigoLimpio = String(codigo ?? "").trim();

  if (!dniValido(dniLimpio) || !/^\d{6}$/.test(codigoLimpio)) {
    return { ok: false, error: ERROR_CODIGO };
  }

  // Además del tope de 5 intentos por código (ver lib/turno-sesion.ts), este
  // cupo por IP impide pedir códigos nuevos en loop para seguir probando.
  if (!(await permitirPorIp("turno-verificar", 10, UNA_HORA))) {
    return { ok: false, error: ERROR_LIMITE };
  }

  return verificarCodigo(dniLimpio, codigoLimpio);
}

/** El turno de la sesión verificada. Sin parámetros: el cliente sale de la cookie. */
export async function obtenerMiTurnoAction(): Promise<TurnoPublico | null> {
  const clienteId = await getClienteSesion();
  if (!clienteId) return null;
  return obtenerTurnoDeCliente(supabaseAdmin, clienteId);
}

export async function cerrarSesionTurnoAction(): Promise<void> {
  await cerrarSesion();
}

export type AccionTurnoState = { ok: true } | { ok: false; error: string };

/**
 * Cancela el turno. El `id` que llega se usa sólo para acotar el UPDATE: la
 * condición que realmente autoriza es el `cliente_id` de la sesión, así que
 * mandar el id de un turno ajeno no libera nada.
 */
export async function liberarTurnoAction(id: string): Promise<AccionTurnoState> {
  const clienteId = await getClienteSesion();
  if (!clienteId) return { ok: false, error: ERROR_SESION };

  const turnoId = String(id ?? "");

  // Hay que leer esto ANTES de liberar: el UPDATE pone cliente_id en null, y
  // después ya no queda forma de saber a quién avisarle ni de qué turno era.
  // El filtro por cliente_id evita que esto sirva para espiar turnos ajenos.
  const aCancelar = await turnoDeSesion(turnoId, clienteId);

  const ok = await liberarTurno(supabaseAdmin, turnoId, clienteId);
  if (!ok) return { ok: false, error: "No pudimos cancelar el turno. Probá de nuevo." };

  if (aCancelar) {
    avisarCancelacion(clienteId, aCancelar).catch(() => {});
  }

  // El turno ya no existe: la sesión no tiene nada más que gestionar.
  await cerrarSesion();
  return { ok: true };
}

/** Fecha y hora del turno `turnoId`, sólo si es de este cliente y sigue reservado. */
async function turnoDeSesion(turnoId: string, clienteId: string): Promise<{ fecha: string; hora: string } | null> {
  if (!supabaseAdmin) return null;

  const { data } = await supabaseAdmin
    .from("turnos_antropometria")
    .select("fecha, hora")
    .eq("id", turnoId)
    .eq("cliente_id", clienteId)
    .eq("estado", "reservado")
    .maybeSingle();

  return data ? { fecha: data.fecha, hora: String(data.hora).slice(0, 5) } : null;
}

/** Datos de contacto del cliente. Null si no se pueden leer o falta el mail. */
async function contactoDeCliente(clienteId: string): Promise<{ nombre: string; email: string } | null> {
  if (!supabaseAdmin) return null;

  const { data } = await supabaseAdmin
    .from("antropometria_clientes")
    .select("nombre, email")
    .eq("id", clienteId)
    .maybeSingle();

  return data?.email ? { nombre: data.nombre ?? "", email: data.email } : null;
}

/**
 * Mail de "tu turno quedó cancelado". Fire-and-forget: la cancelación ya se
 * hizo, no tiene sentido mostrar un error por un mail que no salió.
 */
async function avisarCancelacion(clienteId: string, turno: { fecha: string; hora: string }): Promise<void> {
  const contacto = await contactoDeCliente(clienteId);
  if (!contacto) return;

  await enviarCancelacionTurno({
    nombre: contacto.nombre,
    email: contacto.email,
    fecha: turno.fecha,
    hora: turno.hora,
  });
}

/**
 * Reprograma un turno en una sola transacción de base de datos (función
 * `reprogramar_turno`, ver migración): libera el viejo y reserva el nuevo
 * como una unidad. Si el nuevo horario se ocupó justo antes, la excepción
 * revierte también la liberación del viejo — el cliente nunca se queda sin
 * ningún turno reservado.
 *
 * El `p_cliente_id` que recibe la función SQL viene de la cookie verificada,
 * no de un argumento: antes se aceptaba tal cual del navegador, y como la
 * búsqueda por DNI devolvía ese id, cualquiera podía mover el turno de otro.
 */
export async function reprogramarTurnoAction(
  turnoActualId: string,
  nuevoTurnoId: string,
): Promise<AccionTurnoState> {
  const clienteId = await getClienteSesion();
  if (!clienteId) return { ok: false, error: ERROR_SESION };

  // El cupo va por cliente y no por IP: la cookie de sesión sirve desde
  // cualquier lado, así que limitar por IP se esquiva rotando de red. El
  // cliente es la identidad estable, y además es el dueño del buzón que
  // recibiría los mails.
  //
  // Sin esto, alternar entre dos horarios libres dispara un mail por vuelta
  // sin tope. El problema no es el spam en sí: el código de verificación
  // también sale por Resend, así que agotar la cuota deja a TODO el mundo sin
  // poder entrar a gestionar su turno.
  if (!(await permitir(`turno-reprogramar:cliente:${clienteId}`, 5, UNA_HORA))) {
    return { ok: false, error: "Cambiaste el horario varias veces seguidas. Esperá un rato." };
  }

  const actual = String(turnoActualId ?? "");
  const nuevo = String(nuevoTurnoId ?? "");

  if (isDemo) {
    const resultado = reprogramarTurnoDemo(actual, nuevo, clienteId);
    return resultado.ok ? { ok: true } : { ok: false, error: resultado.error };
  }

  if (!supabaseAdmin) return { ok: false, error: "El sistema de turnos todavía no está configurado." };

  // El horario viejo se lee ANTES del cambio, para poder mostrarlo tachado en
  // el mail. Si falla, no se aborta nada: es decorativo.
  const anterior = await obtenerTurnoDeCliente(supabaseAdmin, clienteId).catch(() => null);

  const { data, error } = await supabaseAdmin.rpc("reprogramar_turno", {
    p_turno_actual_id: actual,
    p_nuevo_turno_id: nuevo,
    p_cliente_id: clienteId,
  });

  if (error) {
    if (error.message.includes("OCUPADO")) {
      return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };
    }
    return { ok: false, error: "Algo salió mal al reprogramar. Probá de nuevo." };
  }

  if (data === "NO_ENCONTRADO") {
    return { ok: false, error: "No pudimos encontrar tu turno actual. Probá de nuevo." };
  }

  avisarReprogramacion(clienteId, anterior).catch(() => {});

  return { ok: true };
}

/**
 * Mail de "tu turno cambió de horario". Fire-and-forget: si el envío falla, la
 * reprogramación ya se hizo igual y no tiene sentido mostrarle un error a
 * alguien cuyo turno sí se movió.
 *
 * Tanto el destinatario como el horario nuevo salen de la base después del
 * cambio — nada de esto viaja desde el navegador.
 */
async function avisarReprogramacion(clienteId: string, anterior: TurnoPublico | null): Promise<void> {
  if (!supabaseAdmin) return;

  const [contacto, nuevoTurno] = await Promise.all([
    contactoDeCliente(clienteId),
    obtenerTurnoDeCliente(supabaseAdmin, clienteId),
  ]);

  if (!contacto || !nuevoTurno) return;

  await enviarReprogramacionTurno({
    nombre: contacto.nombre,
    email: contacto.email,
    fecha: nuevoTurno.fecha,
    hora: nuevoTurno.hora,
    fechaAnterior: anterior?.fecha,
    horaAnterior: anterior?.hora,
  });
}

export type ReservarState =
  | { ok: true; fecha: string; hora: string }
  | { ok: false; error: string; dniDuplicado?: true };

/**
 * Reserva un turno. Los datos se validan de nuevo acá aunque el formulario
 * ya los haya chequeado (ver lib/validacion-turno.ts): las reglas del
 * navegador son comodidad, no control de acceso.
 *
 * La fecha y hora del mail de confirmación salen de la fila reservada, no de
 * lo que dijo quien llamó — antes viajaban desde el cliente hasta el cuerpo
 * del mail, que se manda con nuestro dominio verificado.
 */
export async function reservarTurnoAction(id: string, datos: unknown): Promise<ReservarState> {
  const turnoId = String(id ?? "");
  if (!turnoId) return { ok: false, error: "Elegí un horario." };

  const validacion = parsearDatosCliente(datos);
  if (!validacion.ok) return { ok: false, error: validacion.error };

  if (!(await permitirPorIp("turno-reservar", 5, UNA_HORA))) {
    return { ok: false, error: ERROR_LIMITE };
  }

  try {
    const reserva = await reservarTurno(supabaseAdmin, turnoId, validacion.datos);
    if (!reserva) {
      return { ok: false, error: "Ups, ese horario se acaba de ocupar. Elegí otro, por favor." };
    }

    enviarConfirmacionTurno({
      nombre: validacion.datos.nombre,
      email: validacion.datos.email,
      fecha: reserva.fecha,
      hora: reserva.hora,
    }).catch(() => {});

    return { ok: true, fecha: reserva.fecha, hora: reserva.hora };
  } catch (e) {
    if (e instanceof Error && e.message === "DATOS_CLIENTE_NO_COINCIDEN") {
      return {
        ok: false,
        error:
          "No pudimos validar esos datos. Usá el mismo email de tu reserva anterior o contactá al profesor.",
      };
    }
    if (e instanceof Error && e.message === "DNI_DUPLICADO") {
      return {
        ok: false,
        dniDuplicado: true,
        error:
          "Ese DNI ya tiene un turno reservado. Buscalo en “Gestionar mi turno” para cancelarlo o cambiarlo antes de reservar uno nuevo.",
      };
    }
    return { ok: false, error: "Algo salió mal al reservar. Probá de nuevo." };
  }
}
