"use server";

import { revalidatePath } from "next/cache";
import { esPdfValido } from "@/lib/archivo";
import { getAdminActual, listarAdmins } from "@/lib/admin-auth";
import { crearAlumno, crearAlumnoDeControl } from "@/lib/alumnos";
import { obtenerAccesoTemporal } from "@/lib/accesos-temporales";
import type { ColorNota } from "@/lib/nota-fijado";
import { desfijarAlumno, fijarAlumno, guardarColorFijado, guardarNotaFijado, listarFijados, reordenarFijados, type Fijado } from "@/lib/alumnos-fijados";
import { borrarLista, cambiarMiembroLista, crearLista, listarListas, renombrarLista, type ListaAlumnos } from "@/lib/listas-alumnos";
import { enviarCredencialesAlumno } from "@/lib/resend";
import {
  eliminarResultadoAntropometria,
  enviarResultadoPorMailAntropometria,
  listarResultadosAntropometria,
  subirResultadoAntropometria,
  urlDescargaResultadoAntropometria,
} from "@/lib/antropometria";
import {
  actualizarAlumno,
  cambiarEstadoAlumno,
  cambiarResponsableAlumno,
  eliminarAlumnoPermanente,
  listarAlumnos,
  listarUltimaActividad,
  obtenerAlumnoPorId,
  obtenerHistorialEjerciciosAlumno,
} from "@/lib/rutina-admin";
import {
  crearNuevoPeriodo,
  listarDatosDeRenovacion,
  listarModalidades,
  listarPeriodosArchivados,
  sumarSemanas,
  vaciarRutinasDelPeriodo,
} from "@/lib/periodos";
import { fechaDeCobro } from "@/lib/renovacion";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fechaFinDesdeSemanas, fechaISO, hoyArgentina } from "@/lib/fecha";
import { parsearMontoCuota, sincronizarCuotaConPeriodo } from "@/lib/finanzas";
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

/** Los alumnos que el admin actual fijó arriba de la lista, en su orden. */
export async function listarFijadosAction(): Promise<Fijado[]> {
  const admin = await getAdminActual();
  if (!admin) return [];
  return listarFijados(admin.id);
}

export async function guardarNotaFijadoAction(alumnoId: string, nota: string): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await guardarNotaFijado(admin.id, alumnoId, nota);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
}

export async function guardarColorFijadoAction(alumnoId: string, color: ColorNota | null): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await guardarColorFijado(admin.id, alumnoId, color);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
}

export async function cambiarFijadoAction(alumnoId: string, fijado: boolean, nota?: string): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = fijado ? await fijarAlumno(admin.id, alumnoId, nota) : await desfijarAlumno(admin.id, alumnoId);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
}

export async function reordenarFijadosAction(idsEnOrden: string[]): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await reordenarFijados(admin.id, idsEnOrden);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
}

/** Las listas propias del admin actual ("Por terminar"…), con sus alumnos. */
export async function listarListasAction(): Promise<ListaAlumnos[]> {
  const admin = await getAdminActual();
  if (!admin) return [];
  return listarListas(admin.id);
}

export async function crearListaAction(nombre: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await crearLista(admin.id, nombre);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true, id: resultado.id };
}

export async function renombrarListaAction(listaId: string, nombre: string): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await renombrarLista(admin.id, listaId, nombre);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
}

export async function borrarListaAction(listaId: string): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await borrarLista(admin.id, listaId);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
}

export async function cambiarMiembroListaAction(listaId: string, alumnoId: string, dentro: boolean): Promise<AccionState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };
  const resultado = await cambiarMiembroLista(admin.id, listaId, alumnoId, dentro);
  if ("error" in resultado) return { ok: false, error: resultado.error };
  return { ok: true };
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
  | { ok: true; control: false; nombre: string; email: string; password: string }
  | { ok: true; control: true; nombre: string }
  | { ok: false; error: string }
  | undefined;

export async function crearAlumnoAction(
  _state: CrearAlumnoState,
  formData: FormData,
): Promise<CrearAlumnoState> {
  const admin = await getAdminActual();
  if (!admin) return { ok: false, error: "No autorizado." };

  const nombre = String(formData.get("nombre") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  // Alumno de control: sin correo ni acceso a la app (lib/alumnos-control.ts).
  const control = formData.get("control") === "on";

  if (control ? !nombre : !nombre || !email) {
    return { ok: false, error: control ? "Completá el nombre." : "Completá nombre y email." };
  }

  // Responsable = el que da de alta, salvo que elija otro admin en el form.
  const responsableCrudo = String(formData.get("responsableId") ?? "").trim();
  let responsableId = admin.id;
  if (responsableCrudo && responsableCrudo !== admin.id) {
    const admins = await listarAdmins();
    if (!admins.some((a) => a.id === responsableCrudo)) return { ok: false, error: "Elegí un responsable válido." };
    responsableId = responsableCrudo;
  }

  try {
    if (control) {
      await crearAlumnoDeControl(nombre, responsableId);
      revalidatePath("/admin/entrenamientos/alumnos");
      return { ok: true, control: true, nombre };
    }
    const { password } = await crearAlumno(nombre, email, responsableId);
    enviarCredencialesAlumno({ nombre, email, password }).catch(() => {});
    revalidatePath("/admin/entrenamientos/alumnos");
    return { ok: true, control: false, nombre, email, password };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo crear el alumno.",
    };
  }
}

export type AccionState = { ok: true; aviso?: string } | { ok: false; error: string } | undefined;

export type AccesoAlumnoState =
  | { ok: true; nombre: string; email: string; password: string | null; soloAntropometria: boolean }
  | { ok: false; error: string };

/**
 * El acceso del alumno para reenviárselo. `password` null = ya eligió su
 * propia clave (o la cuenta es anterior a 2.46): no hay nada para mandar.
 */
export async function obtenerAccesoAlumnoAction(alumnoId: string): Promise<AccesoAlumnoState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  const alumno = await obtenerAlumnoPorId(alumnoId);
  if (!alumno) return { ok: false, error: "No se encontró el alumno." };
  if (alumno.esControl) return { ok: false, error: "Es un alumno de control: no tiene acceso a la app." };
  const acceso = await obtenerAccesoTemporal(alumnoId);
  if (!acceso.ok) return { ok: false, error: acceso.error };
  return { ok: true, nombre: alumno.nombre, email: alumno.email, password: acceso.password, soloAntropometria: alumno.soloAntropometria };
}

/** Vuelve a mandar el mail de bienvenida con la clave temporal vigente. */
export async function reenviarAccesoPorMailAction(alumnoId: string): Promise<AccionState> {
  const acceso = await obtenerAccesoAlumnoAction(alumnoId);
  if (!acceso.ok) return acceso;
  if (!acceso.password) return { ok: false, error: "El alumno ya cambió la clave: no hay acceso para reenviar." };
  try {
    await enviarCredencialesAlumno({
      nombre: acceso.nombre,
      email: acceso.email,
      password: acceso.password,
      soloAntropometria: acceso.soloAntropometria,
    });
  } catch {
    return { ok: false, error: "No se pudo mandar el mail. Probá de nuevo o pasáselo por WhatsApp." };
  }
  return { ok: true };
}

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

export async function cambiarResponsableAlumnoAction(id: string, responsableId: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  const admins = await listarAdmins();
  if (!admins.some((a) => a.id === responsableId)) return { ok: false, error: "Elegí un responsable válido." };

  const resultado = await cambiarResponsableAlumno(id, responsableId);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${id}`);
  revalidatePath("/admin/finanzas", "layout");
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
  // Sus cuotas siguen en Finanzas, pero ya sin link a la ficha.
  revalidatePath("/admin/finanzas", "layout");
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
  // ANTERIOR del alumno (antes de este update) para saber si hay que crear,
  // mover o cerrar la cuota vigente. Las cuotas de períodos archivados no se
  // tocan: ya no son vigentes.
  const { data: alumnoAntes, error: errorAlumnoAntes } = await supabaseAdmin
    .from("alumnos")
    .select("periodo_inicio")
    .eq("id", alumnoId)
    .maybeSingle();
  // Sin saber el inicio anterior no se puede sincronizar sin arriesgar una
  // cuota duplicada: mejor frenar antes de tocar el período.
  if (errorAlumnoAntes) return { ok: false, error: "No se pudo leer el período actual del alumno." };
  const periodoInicioAnterior = alumnoAntes?.periodo_inicio ?? null;

  const { error } = await supabaseAdmin
    .from("alumnos")
    .update({
      periodo_inicio: inicio || null,
      periodo_fin: fin,
      cantidad_semanas: cantidadSemanas,
      entrenamientos_por_semana: entrenamientosPorSemana,
      mensaje_periodo: mensaje || null,
      // Un paciente de antropometría que arranca un período ya es un alumno más.
      ...(inicio ? { solo_antropometria: false } : {}),
    })
    .eq("id", alumnoId);

  if (error) return { ok: false, error: "No se pudo guardar el período." };

  const cuota = await sincronizarCuotaConPeriodo({
    actorAdminId: admin.id,
    alumnoId,
    periodoInicioAnterior,
    periodoInicioNuevo: inicio || null,
  });
  if ("error" in cuota) console.error("Finanzas: no se pudo sincronizar la cuota", cuota.error);

  revalidatePath("/admin/entrenamientos/alumnos");
  // El mensaje del período lo lee el alumno en su panel: sin esto lo seguiría
  // viendo viejo hasta que la página se revalide sola.
  revalidatePath("/entrenamientos");
  revalidatePath("/admin/finanzas", "layout");
  if ("error" in cuota) return { ok: true, aviso: `El período se guardó, pero no su cuota: ${cuota.error}` };
  return { ok: true };
}

export async function listarPeriodosArchivadosAction(alumnoId: string) {
  if (!(await getAdminActual())) return [];
  if (!alumnoId) return [];
  return listarPeriodosArchivados(alumnoId);
}

/**
 * Cierra el período vigente (queda como historial, con sus días y lo que el
 * alumno registró) y arranca uno nuevo con las semanas ya creadas: en blanco, o
 * con la misma rutina si viene `repetirRutina`. `mesCuota` ("2027-01") es el mes
 * en el que cuenta la plata si la cuota ya está pagada; sin eso cuenta hoy.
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

  const monto = parsearMontoCuota(montoCrudo);
  if (!monto.ok) return { ok: false, error: monto.error };
  const estadoPago: EstadoPago = estadoPagoCrudo === "pagado" ? "pagado" : "pendiente";
  if (estadoPago === "pagado" && !(monto.data !== null && monto.data > 0)) {
    return { ok: false, error: "Para marcar la cuota como pagada cargá un monto mayor a $0." };
  }

  const mesCuota = String(formData.get("mesCuota") ?? "").trim();
  let fechaPago: string | null = null;
  if (estadoPago === "pagado" && mesCuota) {
    fechaPago = fechaDeCobro(mesCuota, fechaISO(hoyArgentina()));
    if (!fechaPago) return { ok: false, error: "Elegí en qué mes cuenta la plata." };
  }
  // Ausente = no se controla (la ficha de un alumno siempre se ve al día).
  const finEsperado = formData.has("finEsperado") ? String(formData.get("finEsperado")).trim() || null : undefined;

  const resultado = await crearNuevoPeriodo(
    alumnoId,
    inicio,
    cantidadSemanas,
    { actorAdminId: admin.id, monto: monto.data, estadoPago, fechaPago },
    { repetirRutina: formData.get("repetirRutina") === "1", finEsperado },
  );
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  revalidatePath("/entrenamientos");
  revalidatePath("/admin/finanzas", "layout");
  return resultado.aviso ? { ok: true, aviso: resultado.aviso } : { ok: true };
}

/** Estira el período de un alumno (más semanas, mismo período y misma cuota). */
export async function sumarSemanasAction(alumnoId: string, semanas: number, finEsperado: string): Promise<AccionState> {
  if (!(await getAdminActual())) return { ok: false, error: "No autorizado." };
  if (!alumnoId || !finEsperado) return { ok: false, error: "Falta el alumno." };

  const resultado = await sumarSemanas(alumnoId, semanas, finEsperado);
  if ("error" in resultado) return { ok: false, error: resultado.error };

  revalidatePath(`/admin/entrenamientos/alumnos/${alumnoId}`);
  revalidatePath("/entrenamientos");
  return { ok: true };
}

/** Lo que muestra la revisión antes de renovar a varios; null si no se pudo leer. */
export async function listarDatosDeRenovacionAction(alumnoIds: string[]) {
  if (!(await getAdminActual())) return null;
  return listarDatosDeRenovacion(alumnoIds.slice(0, 200));
}

export async function listarModalidadesAction() {
  if (!(await getAdminActual())) return {};
  return listarModalidades();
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
  if (!alumnoId || !(archivo instanceof File) || !(await esPdfValido(archivo))) {
    return { ok: false, error: "Elegí un archivo PDF válido." };
  }

  const resultado = await subirResultadoAntropometria(alumnoId, archivo, archivo.name);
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

/** Link temporal para bajar el PDF y pasárselo a mano a quien no tiene mail (los alumnos de control). */
export async function urlDescargaResultadoAlumnoAction(id: string): Promise<string | null> {
  if (!(await getAdminActual())) return null;
  return urlDescargaResultadoAntropometria(id);
}
