"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { esPdfValido } from "@/lib/archivo";
import { ahoraArgentina } from "@/lib/fecha";
import { esModificable, montoInicialCobro, motivoNoAnotable, type MontoInicial } from "@/lib/agenda-antropometria";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { validarDatosPaciente, validarMontoCobro } from "@/lib/validacion-paciente";
import {
  actualizarClienteAntropometria,
  agregarHorario,
  asignarTurno,
  cambiarPaciente,
  cobrarTurno,
  crearClienteAntropometria,
  crearTurnosParaDias,
  deshacerCobro,
  eliminarTurnosDia,
  getProximosReservados,
  getTurnosPorRango,
  liberarTurno,
  listarClientesAntropometria,
  marcarRecordatorio,
  ultimoMontoDelPaciente,
  moverTurno,
  obtenerTurno,
  quitarHorario,
  type ClienteAntropometria,
  type Turno,
} from "@/lib/turnos";
import {
  eliminarResultadoAntropometria,
  enviarResultadoPorMailAntropometria,
  listarResultadosAntropometriaCliente,
  subirResultadoAntropometriaCliente,
  urlDescargaResultadoAntropometria,
} from "@/lib/antropometria";

import { darAccesoPaciente, type ResultadoAccesoPaciente } from "@/lib/acceso-paciente";
import { enviarCredencialesAlumno } from "@/lib/resend";

const SIN_CONFIGURAR = "La agenda todavía no está configurada.";
const NO_AUTORIZADO = "No autorizado.";
const YA_PASO = "Ese turno ya pasó: no se puede cambiar.";
const RUTA = "/admin/turnos";
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;
type Resultado = { ok: true } | { ok: false; error: string };

function fallo(error: string): Resultado {
  return { ok: false, error };
}

/**
 * Corre `operacion` sólo si hay admin y Supabase. Los errores inesperados se
 * convierten en un mensaje para la pantalla en vez de romperla.
 */
async function conAdmin(operacion: () => Promise<Resultado>): Promise<Resultado> {
  if (!(await getAdminActual())) return fallo(NO_AUTORIZADO);
  if (!supabaseAdmin) return fallo(SIN_CONFIGURAR);
  try {
    const resultado = await operacion();
    if (resultado.ok) revalidatePath(RUTA);
    return resultado;
  } catch (error) {
    console.error("[admin/turnos]", error);
    return fallo("Algo salió mal. Probá de nuevo.");
  }
}

/**
 * Lee el turno de la base (no del navegador) y confirma que todavía no pasó:
 * los turnos pasados son de sólo lectura, salvo el cobro.
 */
async function turnoModificable(id: string): Promise<Turno | string> {
  const turno = await obtenerTurno(supabaseAdmin, id);
  if (!turno) return "No se encontró el turno.";
  if (!esModificable(turno, ahoraArgentina())) return YA_PASO;
  return turno;
}

// ---------------------------------------------------------------------------
// Lectura
// ---------------------------------------------------------------------------

export async function getTurnosPorRangoAction(desde: string, hasta: string): Promise<Turno[]> {
  if (!(await getAdminActual()) || !supabaseAdmin) return [];
  if (!FECHA_RE.test(desde) || !FECHA_RE.test(hasta)) return [];
  return getTurnosPorRango(supabaseAdmin, desde, hasta);
}

export async function getProximosReservadosAction(): Promise<Turno[]> {
  if (!(await getAdminActual()) || !supabaseAdmin) return [];
  return getProximosReservados(supabaseAdmin);
}

/** Con qué monto arranca la hoja de Cobrar de este turno. */
export async function montoInicialCobroAction(turnoId: string): Promise<MontoInicial | null> {
  if (!(await getAdminActual()) || !supabaseAdmin) return null;
  const turno = await obtenerTurno(supabaseAdmin, turnoId);
  if (!turno?.cliente) return null;
  return montoInicialCobro(await ultimoMontoDelPaciente(supabaseAdmin, turno.cliente.id));
}

// ---------------------------------------------------------------------------
// Horarios
// ---------------------------------------------------------------------------

export async function crearTurnosParaDiasAction(
  fechas: string[],
  horaInicio: string,
  horaFin: string,
  duracionMin: number,
): Promise<{ ok: true; creados: number } | { ok: false; error: string }> {
  if (!(await getAdminActual())) return { ok: false, error: NO_AUTORIZADO };
  if (!supabaseAdmin) return { ok: false, error: SIN_CONFIGURAR };
  const hoy = ahoraArgentina().fecha;
  if (
    fechas.length === 0 ||
    fechas.length > 62 ||
    fechas.some((f) => !FECHA_RE.test(f) || f < hoy) ||
    !HORA_RE.test(horaInicio) ||
    !HORA_RE.test(horaFin) ||
    !Number.isInteger(duracionMin) ||
    duracionMin < 5 ||
    duracionMin > 240
  ) {
    return { ok: false, error: "Revisá los días y el horario." };
  }
  try {
    const creados = await crearTurnosParaDias(supabaseAdmin, fechas, horaInicio, horaFin, duracionMin);
    revalidatePath(RUTA);
    return { ok: true, creados };
  } catch (error) {
    console.error("[admin/turnos] crear horarios", error);
    return { ok: false, error: "No se pudieron crear los horarios. Probá de nuevo." };
  }
}

export async function agregarHorarioAction(fecha: string, hora: string): Promise<Resultado> {
  return conAdmin(async () => {
    if (!FECHA_RE.test(fecha) || !HORA_RE.test(hora)) return fallo("Revisá el horario.");
    if (!esModificable({ fecha, hora }, ahoraArgentina())) return fallo("Ese horario ya pasó.");
    const r = await agregarHorario(supabaseAdmin, fecha, hora);
    return r === "existe" ? fallo("Ese horario ya existe.") : { ok: true };
  });
}

export async function quitarHorarioAction(id: string): Promise<Resultado> {
  return conAdmin(async () => {
    const turno = await turnoModificable(id);
    if (typeof turno === "string") return fallo(turno);
    return (await quitarHorario(supabaseAdmin, id)) ? { ok: true } : fallo("Ese horario ya no está libre.");
  });
}

export async function eliminarTurnosDiaAction(fecha: string): Promise<Resultado> {
  return conAdmin(async () => {
    if (!FECHA_RE.test(fecha) || fecha < ahoraArgentina().fecha) return fallo("Ese día ya pasó.");
    await eliminarTurnosDia(supabaseAdmin, fecha);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Pacientes en turnos
// ---------------------------------------------------------------------------

/**
 * Anota a un paciente en un horario libre (o se lo cambia a un turno ya
 * reservado, con `cambiar`). Con `clienteId` usa uno existente; si no, crea
 * uno nuevo con `datos`.
 */
export async function anotarPacienteAction(p: {
  turnoId: string;
  clienteId?: string;
  datos?: Record<string, unknown>;
  cambiar?: boolean;
}): Promise<Resultado> {
  return conAdmin(async () => {
    const turno = await turnoModificable(p.turnoId);
    if (typeof turno === "string") return fallo(turno);
    const motivo = motivoNoAnotable(turno, Boolean(p.cambiar));
    if (motivo) return fallo(motivo);

    let clienteId = p.clienteId;
    if (!clienteId) {
      const validacion = validarDatosPaciente(p.datos ?? {});
      if (!validacion.ok) return fallo(validacion.error);
      const creado = await crearClienteAntropometria(supabaseAdmin, validacion.datos);
      if ("error" in creado) return fallo(creado.error);
      clienteId = creado.id;
    }

    const ok = p.cambiar
      ? await cambiarPaciente(supabaseAdmin, p.turnoId, clienteId)
      : await asignarTurno(supabaseAdmin, p.turnoId, clienteId);
    return ok ? { ok: true } : fallo(p.cambiar ? "Ese turno ya no está reservado." : "Ese horario ya está ocupado.");
  });
}

export async function cancelarTurnoAction(id: string): Promise<Resultado> {
  return conAdmin(async () => {
    const turno = await turnoModificable(id);
    if (typeof turno === "string") return fallo(turno);
    return (await liberarTurno(supabaseAdmin, id)) ? { ok: true } : fallo("Ese turno ya no está reservado.");
  });
}

export async function moverTurnoAction(origenId: string, destinoId: string): Promise<Resultado> {
  return conAdmin(async () => {
    const origen = await turnoModificable(origenId);
    if (typeof origen === "string") return fallo(origen);
    const destino = await turnoModificable(destinoId);
    if (typeof destino === "string") return fallo(destino);
    return (await moverTurno(supabaseAdmin, origenId, destinoId))
      ? { ok: true }
      : fallo("No se pudo mover: el horario nuevo ya no está libre.");
  });
}

export async function marcarRecordatorioAction(id: string, enviado: boolean): Promise<Resultado> {
  return conAdmin(async () => {
    await marcarRecordatorio(supabaseAdmin, id, enviado);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Cobro (se puede también en turnos pasados: se cobra después del turno)
// ---------------------------------------------------------------------------

export async function cobrarTurnoAction(turnoId: string, montoTexto: string): Promise<Resultado> {
  const admin = await getAdminActual();
  if (!admin) return fallo(NO_AUTORIZADO);
  return conAdmin(async () => {
    const monto = validarMontoCobro(montoTexto);
    if (!monto.ok) return fallo(monto.error);
    const r = await cobrarTurno(supabaseAdmin, { turnoId, monto: monto.monto, adminId: admin.id });
    if ("error" in r) return fallo(r.error);
    revalidatePath("/admin/finanzas");
    return { ok: true };
  });
}

export async function deshacerCobroAction(turnoId: string): Promise<Resultado> {
  return conAdmin(async () => {
    await deshacerCobro(supabaseAdmin, turnoId);
    revalidatePath("/admin/finanzas");
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Clientes y resultados en PDF
// ---------------------------------------------------------------------------

export async function listarClientesAntropometriaAction(): Promise<ClienteAntropometria[]> {
  if (!(await getAdminActual()) || !supabaseAdmin) return [];
  return listarClientesAntropometria(supabaseAdmin);
}

export async function actualizarClienteAction(id: string, datos: Record<string, unknown>): Promise<Resultado> {
  return conAdmin(async () => {
    const validacion = validarDatosPaciente(datos);
    if (!validacion.ok) return fallo(validacion.error);
    const r = await actualizarClienteAntropometria(supabaseAdmin, id, validacion.datos);
    return "error" in r ? fallo(r.error) : { ok: true };
  });
}

/** Le crea la cuenta de la app a un paciente (o lo vincula a la que ya tiene, si `confirmado`). */
export async function darAccesoPacienteAction(
  clienteId: string,
  email: string,
  confirmado: boolean,
): Promise<ResultadoAccesoPaciente> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: NO_AUTORIZADO };
  if (!supabaseAdmin) return { ok: false, error: SIN_CONFIGURAR };
  const r = await darAccesoPaciente(supabaseAdmin, { clienteId, email, adminId: admin.id, confirmado });
  if (r.ok) {
    if (r.nueva) {
      // Si el mail falla el acceso igual sirve: la clave queda a la vista para pasarla por WhatsApp.
      await enviarCredencialesAlumno({ nombre: r.nombre, email: r.email, password: r.password, soloAntropometria: true }).catch(
        (err) => console.error("[acceso paciente] mail:", err instanceof Error ? err.message : err),
      );
    }
    revalidatePath(RUTA);
    revalidatePath("/admin/entrenamientos/alumnos");
  }
  return r;
}

export async function listarResultadosAntropometriaClienteAction(clienteId: string) {
  if (!(await getAdminActual())) return [];
  return listarResultadosAntropometriaCliente(clienteId);
}

export async function subirResultadoAntropometriaClienteAction(formData: FormData): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: NO_AUTORIZADO };

  const clienteId = String(formData.get("clienteId") ?? "");
  const archivo = formData.get("archivo");
  if (!clienteId || !(archivo instanceof File) || !(await esPdfValido(archivo))) {
    return { ok: false, error: "Elegí un archivo PDF válido." };
  }

  const resultado = await subirResultadoAntropometriaCliente(clienteId, archivo, archivo.name);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(RUTA);
  return { ok: true };
}

export async function eliminarResultadoAntropometriaClienteAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: NO_AUTORIZADO };

  const resultado = await eliminarResultadoAntropometria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(RUTA);
  return { ok: true };
}

export async function enviarResultadoAntropometriaClienteAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: NO_AUTORIZADO };

  const resultado = await enviarResultadoPorMailAntropometria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  return { ok: true };
}

export async function urlDescargaResultadoAction(id: string): Promise<string | null> {
  if (!(await getAdminActual())) return null;
  return urlDescargaResultadoAntropometria(id);
}
