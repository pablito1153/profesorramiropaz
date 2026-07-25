"use server";

import { isDemo } from "@/lib/supabase";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { enviarConfirmacionTurno } from "@/lib/resend";
import {
  buscarTurnoPorTelefono,
  liberarTurno,
  reservarTurno,
  type Turno,
} from "@/lib/turnos";

/**
 * Todas las operaciones que tocan datos de pacientes (reservar, buscar y
 * liberar por teléfono) corren acá con la service role, no con la clave
 * anon: la RLS de turnos_antropometria solo deja leer turnos disponibles
 * públicamente, así que esto tiene que ser server-side (ver migración de
 * RLS y SUPABASE_SETUP.md). En modo demo (sin Supabase configurado),
 * `supabaseAdmin` es null y las funciones de lib/turnos.ts caen solas al
 * modo mock — no hay que gatear nada acá.
 */
export async function reservarTurnoAction(
  id: string,
  nombre: string,
  telefono: string,
  email: string,
  fecha: string,
  hora: string,
): Promise<boolean> {
  const ok = await reservarTurno(supabaseAdmin, id, nombre, telefono, email);
  if (ok && email) {
    enviarConfirmacionTurno({ nombre, email, fecha, hora }).catch(() => {});
  }
  return ok;
}

export async function buscarTurnoPorTelefonoAction(telefono: string): Promise<Turno | null> {
  return buscarTurnoPorTelefono(supabaseAdmin, telefono);
}

export async function liberarTurnoAction(id: string, telefonoEsperado: string): Promise<boolean> {
  return liberarTurno(supabaseAdmin, id, telefonoEsperado);
}

/**
 * Reprograma un turno en una sola transacción de base de datos (función
 * `reprogramar_turno`, ver migración): libera el viejo y reserva el nuevo
 * como una unidad. Si el nuevo horario se ocupó justo antes, la excepción
 * revierte también la liberación del viejo — el paciente nunca se queda
 * sin ningún turno reservado (a diferencia de hacerlo en dos pasos
 * separados desde el cliente, donde un fallo a mitad de camino sí podía
 * dejarlo sin nada; y a diferencia de reservar-antes-de-liberar, que
 * chocaba con el índice único de "un teléfono, un turno reservado").
 */
export async function reprogramarTurnoAction(
  turnoActualId: string,
  nuevoTurnoId: string,
  telefono: string,
  nombre: string,
  email: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (isDemo) {
    // El mock no tiene transacciones: la atomicidad no importa acá (datos
    // en memoria, sin concurrencia real), así que alcanza con el orden
    // simple liberar-y-reservar.
    const liberado = await liberarTurno(supabaseAdmin, turnoActualId, telefono);
    if (!liberado) return { ok: false, error: "No pudimos encontrar tu turno actual. Probá de nuevo." };
    const reservado = await reservarTurno(supabaseAdmin, nuevoTurnoId, nombre, telefono, email);
    if (!reservado) return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };
    return { ok: true };
  }

  if (!supabaseAdmin) return { ok: false, error: "El sistema de turnos todavía no está configurado." };

  const { data, error } = await supabaseAdmin.rpc("reprogramar_turno", {
    p_turno_actual_id: turnoActualId,
    p_nuevo_turno_id: nuevoTurnoId,
    p_telefono: telefono,
    p_nombre: nombre,
    p_email: email,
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
