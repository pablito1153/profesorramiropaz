"use server";

import { getAdminActual } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  crearTurnosParaDias,
  eliminarTurnosDia,
  getTurnosAdmin,
  getTurnosPorRango,
  liberarTurno,
  type Turno,
} from "@/lib/turnos";

const SIN_CONFIGURAR = "El sistema de turnos todavía no está configurado.";

/**
 * Panel de admin de turnos: antes corría entero en el cliente con la
 * clave anon (ver TurnosPanel.tsx), dependiendo de RLS abiertas para ver
 * y gestionar reservas de todos los pacientes. Ahora pasa por acá, con
 * service role y el chequeo de admin explícito en cada action.
 */
export async function getTurnosAdminAction(): Promise<Turno[]> {
  if (!(await getAdminActual())) return [];
  if (!supabaseAdmin) return [];
  return getTurnosAdmin(supabaseAdmin);
}

export async function getTurnosPorRangoAction(desde: string, hasta: string): Promise<Turno[]> {
  if (!(await getAdminActual())) return [];
  if (!supabaseAdmin) return [];
  return getTurnosPorRango(supabaseAdmin, desde, hasta);
}

export async function crearTurnosParaDiasAction(
  fechas: string[],
  horaInicio: string,
  horaFin: string,
  duracionMin: number,
): Promise<number> {
  if (!(await getAdminActual())) throw new Error("No autorizado.");
  if (!supabaseAdmin) throw new Error(SIN_CONFIGURAR);
  return crearTurnosParaDias(supabaseAdmin, fechas, horaInicio, horaFin, duracionMin);
}

export async function eliminarTurnosDiaAction(fecha: string): Promise<number> {
  if (!(await getAdminActual())) throw new Error("No autorizado.");
  if (!supabaseAdmin) throw new Error(SIN_CONFIGURAR);
  return eliminarTurnosDia(supabaseAdmin, fecha);
}

export async function liberarTurnoAdminAction(id: string): Promise<boolean> {
  if (!(await getAdminActual())) throw new Error("No autorizado.");
  if (!supabaseAdmin) throw new Error(SIN_CONFIGURAR);
  return liberarTurno(supabaseAdmin, id);
}
