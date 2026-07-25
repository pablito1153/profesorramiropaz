"use server";

import { isDemo } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { enviarConfirmacionTurno } from "@/lib/resend";
import {
  buscarTurnoPorDni,
  liberarTurno,
  reprogramarTurnoDemo,
  reservarTurno,
  type DatosCliente,
  type Turno,
} from "@/lib/turnos";

/**
 * Todas las operaciones que tocan datos de clientes (reservar, buscar y
 * liberar por DNI) corren acá con la service role, no con la clave anon: la
 * RLS de turnos_antropometria y antropometria_clientes solo deja leer
 * turnos disponibles públicamente (ver migración de RLS y
 * SUPABASE_SETUP.md). En modo demo (sin Supabase configurado),
 * `supabaseAdmin` es null y las funciones de lib/turnos.ts caen solas al
 * modo mock — no hay que gatear nada acá.
 */
export async function reservarTurnoAction(id: string, datos: DatosCliente, fecha: string, hora: string): Promise<boolean> {
  const ok = await reservarTurno(supabaseAdmin, id, datos);
  if (ok && datos.email) {
    enviarConfirmacionTurno({ nombre: datos.nombre, email: datos.email, fecha, hora }).catch(() => {});
  }
  return ok;
}

export async function buscarTurnoPorDniAction(dni: string): Promise<Turno | null> {
  return buscarTurnoPorDni(supabaseAdmin, dni);
}

export async function liberarTurnoAction(id: string, dniEsperado: string): Promise<boolean> {
  return liberarTurno(supabaseAdmin, id, dniEsperado);
}

/**
 * Reprograma un turno en una sola transacción de base de datos (función
 * `reprogramar_turno`, ver migración): libera el viejo y reserva el nuevo
 * como una unidad. Si el nuevo horario se ocupó justo antes, la excepción
 * revierte también la liberación del viejo — el cliente nunca se queda sin
 * ningún turno reservado. Solo necesita el cliente_id porque sus datos de
 * contacto ya viven en antropometria_clientes.
 */
export async function reprogramarTurnoAction(
  turnoActualId: string,
  nuevoTurnoId: string,
  clienteId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isDemo) {
    return reprogramarTurnoDemo(turnoActualId, nuevoTurnoId, clienteId);
  }

  if (!supabaseAdmin) return { ok: false, error: "El sistema de turnos todavía no está configurado." };

  const { data, error } = await supabaseAdmin.rpc("reprogramar_turno", {
    p_turno_actual_id: turnoActualId,
    p_nuevo_turno_id: nuevoTurnoId,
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

  return { ok: true };
}
