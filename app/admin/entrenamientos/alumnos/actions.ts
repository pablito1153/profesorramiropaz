"use server";

import { revalidatePath } from "next/cache";
import { getAdminActual } from "@/lib/admin-auth";
import { crearAlumno } from "@/lib/alumnos";
import { enviarCredencialesAlumno } from "@/lib/resend";
import {
  eliminarResultadoAntropometria,
  enviarResultadoPorMailAntropometria,
  listarResultadosAntropometria,
  subirResultadoAntropometria,
} from "@/lib/antropometria";
import {
  actualizarAlumno,
  cambiarEstadoAlumno,
  eliminarAlumnoPermanente,
  listarAlumnos,
  listarUltimaActividad,
  obtenerAlumnoPorId,
  obtenerHistorialEjerciciosAlumno,
} from "@/lib/rutina-admin";
import { crearNuevoPeriodo, listarPeriodosArchivados, vaciarRutinasDelPeriodo } from "@/lib/periodos";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fechaFinDesdeSemanas } from "@/lib/fecha";
import { calcularAjusteMensualidad, moverMensualidad, borrarMensualidad } from "@/lib/finanzas";
import type { EstadoPago } from "@/lib/finanzas";

export async function listarAlumnosAction() {
  if (!(await getAdminActual())) return [];
  return listarAlumnos();
}

/** Último `created_at` por alumno, para la columna "última actividad". */
export async function listarUltimaActividadAction() {
  if (!(await getAdminActual())) return {};
  return listarUltimaActividad();
}

export async function obtenerAlumnoAction(id: string) {
  if (!(await getAdminActual())) return null;
  return obtenerAlumnoPorId(id);
}

export async function obtenerHistorialEjerciciosAction(id: string) {
  if (!(await getAdminActual())) return [];
  return obtenerHistorialEjerciciosAlumno(id);
}

export type CrearAlumnoState =
  | { ok: true; nombre: string; email: string; password: string }
  | { ok: false; error: string }
  | undefined;

export async function crearAlumnoAction(
  _state: CrearAlumnoState,
  formData: FormData,
): Promise<CrearAlumnoState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!nombre || !email) {
    return { ok: false, error: "Completá nombre y email." };
  }

  try {
    const { password } = await crearAlumno(nombre, email);
    enviarCredencialesAlumno({ nombre, email, password }).catch(() => {});
    revalidatePath("/admin/entrenamientos/alumnos");
    return { ok: true, nombre, email, password };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el alumno.",
    };
  }
}

export type AccionState = { ok: true } | { ok: false; error: string } | undefined;

export async function actualizarAlumnoAction(
  id: string,
  nombre: string,
  email: string,
): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await actualizarAlumno(id, nombre, email.trim().toLowerCase());
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/alumnos");
  return { ok: true };
}

export async function cambiarEstadoAlumnoAction(id: string, activo: boolean): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await cambiarEstadoAlumno(id, activo);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/alumnos");
  return { ok: true };
}

export async function eliminarAlumnoAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarAlumnoPermanente(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath("/admin/entrenamientos/alumnos");
  return { ok: true };
}

export async function actualizarPeriodoAction(_state: AccionState, formData: FormData): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const inicio = String(formData.get("periodoInicio") ?? "").trim();
  const cantidadSemanasCruda = String(formData.get("cantidadSemanas") ?? "").trim();
  const metaCruda = String(formData.get("entrenamientosPorSemana") ?? "").trim();
  const mensaje = String(formData.get("mensajePeriodo") ?? "").trim();

  if (!alumnoId) return { ok: false, error: "Falta el alumno." };

  // La fecha fin ya no la elige el profe directamente: se calcula a partir
  // de inicio + cantidad de semanas (ver fechaFinDesdeSemanas en lib/fecha.ts,
  // mismo ancho de semana que usa numeroSemanaActiva). Sin fecha de inicio no
  // hay período: se limpian inicio/fin/semanas juntos.
  let cantidadSemanas: number | null = null;
  let fin: string | null = null;
  if (inicio) {
    const n = Number(cantidadSemanasCruda);
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, error: "Elegí una cantidad de semanas válida (mayor a 0)." };
    }
    cantidadSemanas = n;
    fin = fechaFinDesdeSemanas(inicio, cantidadSemanas);
  }

  let entrenamientosPorSemana: number | null = null;
  if (metaCruda) {
    const n = Number(metaCruda);
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, error: "Los entrenamientos por semana tienen que ser un número entero mayor a 0." };
    }
    entrenamientosPorSemana = n;
  }
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };

  // Sincronizar Finanzas con el período editado. Se lee el periodo_inicio
  // ANTERIOR del alumno (antes de este update) para saber si hay que mover o
  // borrar la mensualidad vigente — nunca toca una ya archivada, porque una
  // vez archivado el período viejo, alumnos.periodo_inicio ya no apunta a él.
  const { data: alumnoAntes, error: errorAlumnoAntes } = await supabaseAdmin
    .from("alumnos")
    .select("periodo_inicio")
    .eq("id", alumnoId)
    .maybeSingle();
  if (errorAlumnoAntes) {
    console.error("Finanzas: no se pudo leer el periodo_inicio anterior del alumno", errorAlumnoAntes);
  }
  const periodoInicioAnterior = alumnoAntes?.periodo_inicio ?? null;

  const { error } = await supabaseAdmin
    .from("alumnos")
    .update({
      periodo_inicio: inicio || null,
      periodo_fin: fin,
      cantidad_semanas: cantidadSemanas,
      entrenamientos_por_semana: entrenamientosPorSemana,
      mensaje_periodo: mensaje || null,
    })
    .eq("id", alumnoId);

  if (error) return { ok: false, error: "No se pudo guardar el período." };

  const periodoInicioNuevo = inicio || null;
  const ajuste = calcularAjusteMensualidad(periodoInicioAnterior, periodoInicioNuevo);
  if (ajuste.accion === "mover" && periodoInicioAnterior) {
    const resultado = await moverMensualidad({ adminId: admin.id, alumnoId, periodoInicioAnterior, periodoInicioNuevo: ajuste.nuevoPeriodoInicio });
    if ("error" in resultado) console.error("Finanzas: no se pudo sincronizar la mensualidad", resultado.error);
  } else if (ajuste.accion === "borrar" && periodoInicioAnterior) {
    const resultado = await borrarMensualidad({ adminId: admin.id, alumnoId, periodoInicio: periodoInicioAnterior });
    if ("error" in resultado) console.error("Finanzas: no se pudo sincronizar la mensualidad", resultado.error);
  }

  revalidatePath("/admin/entrenamientos/alumnos");
  // El mensaje del período lo lee el alumno en su panel: sin esto lo seguiría
  // viendo viejo hasta que la página se revalide sola.
  revalidatePath("/entrenamientos");
  revalidatePath("/admin/finanzas");
  return { ok: true };
}

export async function listarPeriodosArchivadosAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  if (!alumnoId) return [];
  return listarPeriodosArchivados(alumnoId);
}

/**
 * Cierra el período vigente (queda como historial, con sus días y lo que el
 * alumno registró) y arranca uno nuevo, en blanco, con las semanas ya creadas.
 */
export async function crearNuevoPeriodoAction(_state: AccionState, formData: FormData): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const inicio = String(formData.get("periodoInicio") ?? "").trim();
  const cantidadSemanas = Number(String(formData.get("cantidadSemanas") ?? "").trim());
  const montoCrudo = String(formData.get("montoMensualidad") ?? "").trim();
  const estadoPagoCrudo = String(formData.get("estadoPago") ?? "pendiente").trim();

  if (!alumnoId) return { ok: false, error: "Falta el alumno." };
  if (!inicio) return { ok: false, error: "Elegí la fecha de inicio del período nuevo." };
  if (!Number.isInteger(cantidadSemanas) || cantidadSemanas <= 0) {
    return { ok: false, error: "Elegí una cantidad de semanas válida (mayor a 0)." };
  }

  let monto: number | null = null;
  if (montoCrudo) {
    const n = Number(montoCrudo);
    if (!Number.isInteger(n) || n < 0) {
      return { ok: false, error: "El monto de la mensualidad tiene que ser un número entero mayor o igual a 0." };
    }
    monto = n;
  }
  const estadoPago: EstadoPago = estadoPagoCrudo === "pagado" ? "pagado" : "pendiente";

  const resultado = await crearNuevoPeriodo(alumnoId, inicio, cantidadSemanas, { adminId: admin.id, monto, estadoPago });
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  revalidatePath("/entrenamientos");
  revalidatePath("/admin/finanzas");
  return { ok: true };
}

/** Deja el período actual sin rutinas cargadas, conservando semanas, días e historial. */
export async function vaciarRutinasDelPeriodoAction(alumnoId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId) return { ok: false, error: "Falta el alumno." };

  const resultado = await vaciarRutinasDelPeriodo(alumnoId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  revalidatePath("/entrenamientos");
  return { ok: true };
}

export async function listarResultadosAntropometriaAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  return listarResultadosAntropometria(alumnoId);
}

export async function subirResultadoAntropometriaAction(formData: FormData): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const alumnoId = String(formData.get("alumnoId") ?? "");
  const archivo = formData.get("archivo");
  const esPdf = archivo instanceof File && (archivo.type === "application/pdf" || archivo.name.toLowerCase().endsWith(".pdf"));
  if (!alumnoId || !esPdf) {
    return { ok: false, error: "Elegí un archivo PDF válido." };
  }

  const resultado = await subirResultadoAntropometria(alumnoId, archivo as File, (archivo as File).name);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  revalidatePath("/entrenamientos/historial");
  return { ok: true };
}

export async function eliminarResultadoAntropometriaAction(id: string, alumnoId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await eliminarResultadoAntropometria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  revalidatePath("/entrenamientos/historial");
  return { ok: true };
}

export async function enviarResultadoAntropometriaAction(id: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };

  const resultado = await enviarResultadoPorMailAntropometria(id);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  return { ok: true };
}
