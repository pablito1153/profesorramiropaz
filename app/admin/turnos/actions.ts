"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  crearTurnosParaDias,
  eliminarTurnosDia,
  getTurnosAdmin,
  getTurnosPorRango,
  liberarTurno,
  listarClientesAntropometria,
  type ClienteAntropometria,
  type Turno,
} from "@/lib/turnos";
import {
  eliminarResultadoAntropometria,
  enviarResultadoPorMailAntropometria,
  listarResultadosAntropometriaCliente,
  subirResultadoAntropometriaCliente,
} from "@/lib/antropometria";

const SIN_CONFIGURAR = "El sistema de turnos todavía no está configurado.";

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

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

/**
 * Clientes de antropometría: identidad persistente (nombre, mail, celular,
 * DNI) armada al reservar un turno (ver lib/turnos.ts), independiente de si
 * el turno sigue reservado o no. Acá el admin puede mandarles resultados
 * por mail sin que hagan falta también ser alumnos de entrenamiento.
 */
export async function listarClientesAntropometriaAction(): Promise<ClienteAntropometria[]> {
  if (!(await getAdminActual())) return [];
  if (!supabaseAdmin) return [];
  return listarClientesAntropometria(supabaseAdmin);
}

export async function listarResultadosAntropometriaClienteAction(clienteId: string) {
  if (!(await getAdminActual())) return [];
  return listarResultadosAntropometriaCliente(clienteId);
}

export async function subirResultadoAntropometriaClienteAction(formData: FormData): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const clienteId = String(formData.get("clienteId") ?? "");
  const archivo = formData.get("archivo");
  const esPdf = archivo instanceof File && (archivo.type === "application/pdf" || archivo.name.toLowerCase().endsWith(".pdf"));
  if (!clienteId || !esPdf) {
    return { ok: false, error: "Elegí un archivo PDF válido." };
  }

  const resultado = await subirResultadoAntropometriaCliente(clienteId, archivo as File, (archivo as File).name);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/turnos");
  return { ok: true };
}

export async function eliminarResultadoAntropometriaClienteAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarResultadoAntropometria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/turnos");
  return { ok: true };
}

export async function enviarResultadoAntropometriaClienteAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await enviarResultadoPorMailAntropometria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  return { ok: true };
}
