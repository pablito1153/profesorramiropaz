import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { BloquePlanificado, EjercicioPlanificado, HistorialEjercicio } from "./rutinas";

export type EstadoPeriodo = "vencido" | "proximo" | "activo" | "sin-periodo";

export type AlumnoResumen = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  estadoPeriodo: EstadoPeriodo;
};
export type Ejercicio = { id: string; nombre: string; categoria: string | null; favorito: boolean };

const DIAS_AVISO_VENCIMIENTO = 7;

/** "vencido" si ya pasó, "proximo" si vence dentro de 7 días, "activo" si le queda margen, "sin-periodo" si no tiene fecha de fin. */
export function calcularEstadoPeriodo(periodoFin: string | null, hoy = new Date()): EstadoPeriodo {
  if (!periodoFin) return "sin-periodo";
  const hoyISO = hoy.toISOString().slice(0, 10);
  if (periodoFin < hoyISO) return "vencido";
  const limiteAviso = new Date(hoy);
  limiteAviso.setDate(limiteAviso.getDate() + DIAS_AVISO_VENCIMIENTO);
  const limiteISO = limiteAviso.toISOString().slice(0, 10);
  return periodoFin <= limiteISO ? "proximo" : "activo";
}

export async function listarAlumnos(): Promise<AlumnoResumen[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("alumnos")
    .select("id, nombre, email, activo, periodo_inicio, periodo_fin")
    .order("nombre");
  return (data ?? []).map((a) => ({
    id: a.id,
    nombre: a.nombre,
    email: a.email,
    activo: a.activo,
    periodoInicio: a.periodo_inicio,
    periodoFin: a.periodo_fin,
    estadoPeriodo: calcularEstadoPeriodo(a.periodo_fin),
  }));
}

export async function obtenerAlumnoPorId(id: string): Promise<AlumnoResumen | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin
    .from("alumnos")
    .select("id, nombre, email, activo, periodo_inicio, periodo_fin")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    nombre: data.nombre,
    email: data.email,
    activo: data.activo,
    periodoInicio: data.periodo_inicio,
    periodoFin: data.periodo_fin,
    estadoPeriodo: calcularEstadoPeriodo(data.periodo_fin),
  };
}

export async function actualizarAlumno(
  id: string,
  nombre: string,
  email: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error: errorPerfil } = await supabaseAdmin.from("alumnos").update({ nombre, email }).eq("id", id);
  if (errorPerfil) {
    return {
      error: errorPerfil.code === "23505" ? "Ya hay un alumno con ese email." : "No se pudo actualizar el alumno.",
    };
  }

  const { error: errorAuth } = await supabaseAdmin.auth.admin.updateUserById(id, {
    email,
    user_metadata: { nombre },
  });
  if (errorAuth) return { error: "El perfil se guardó, pero no se pudo actualizar el email de acceso." };

  return { ok: true };
}

export async function cambiarEstadoAlumno(id: string, activo: boolean): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("alumnos").update({ activo }).eq("id", id);
  if (error) return { error: "No se pudo actualizar el estado del alumno." };

  return { ok: true };
}

/** Elimina al alumno y, en cascada, toda su rutina/historial. No se puede deshacer. */
export async function eliminarAlumnoPermanente(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
  if (error) return { error: "No se pudo eliminar al alumno." };

  return { ok: true };
}

export async function listarEjercicios(): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, categoria, favorito")
    .order("categoria", { nullsFirst: false })
    .order("nombre");
  return data ?? [];
}

const LIMITE_SUGERENCIAS = 15;

/** Últimos ejercicios usados por el profesor en cualquier planificación (sin duplicados). */
export async function listarEjerciciosRecientes(limite = LIMITE_SUGERENCIAS): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.rpc("ejercicios_recientes", { p_limit: limite });
  return data ?? [];
}

/** Ejercicios ordenados por cantidad de veces que fueron agregados a una planificación (contador incremental). */
export async function listarEjerciciosMasUtilizados(limite = LIMITE_SUGERENCIAS): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin
    .from("ejercicios")
    .select("id, nombre, categoria, favorito")
    .gt("veces_usado", 0)
    .order("veces_usado", { ascending: false })
    .limit(limite);
  return data ?? [];
}

/** Ejercicios que un alumno puntual ya entrenó, ordenados por última vez asignado. */
export async function listarEjerciciosEntrenadosAlumno(
  alumnoId: string,
  limite = LIMITE_SUGERENCIAS,
): Promise<Ejercicio[]> {
  if (!supabaseAdmin) return [];
  const { data } = await supabaseAdmin.rpc("ejercicios_entrenados_alumno", {
    p_alumno_id: alumnoId,
    p_limit: limite,
  });
  return data ?? [];
}

/** Plan de un alumno (bloques con sus ejercicios) agrupado por fecha puntual ("YYYY-MM-DD"). */
export async function obtenerRutinaAlumno(alumnoId: string): Promise<Record<string, BloquePlanificado[]>> {
  if (!supabaseAdmin) return {};

  const { data } = await supabaseAdmin
    .from("rutina_bloques")
    .select(
      "id, fecha, nombre, orden, rutina_ejercicios(id, series, repeticiones, orden, observaciones, ejercicio_id, ejercicios(nombre))",
    )
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: true })
    .order("orden", { ascending: true })
    .order("orden", { referencedTable: "rutina_ejercicios", ascending: true });

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: number;
    orden: number;
    observaciones: string | null;
    ejercicio_id: string;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };

  const porFecha: Record<string, BloquePlanificado[]> = {};
  for (const row of data ?? []) {
    const r = row as {
      id: string;
      fecha: string;
      nombre: string;
      orden: number;
      rutina_ejercicios: EjercicioRow[] | null;
    };

    const ejercicios: EjercicioPlanificado[] = (r.rutina_ejercicios ?? [])
      .map((re) => {
        const ejercicio = Array.isArray(re.ejercicios) ? re.ejercicios[0] : re.ejercicios;
        return {
          id: re.id,
          ejercicioId: re.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          series: re.series,
          repeticiones: re.repeticiones,
          orden: re.orden,
          observaciones: re.observaciones,
          media: [], // el calendario de admin no necesita mostrar fotos/videos acá
        };
      })
      .sort((a, b) => a.orden - b.orden);

    (porFecha[r.fecha] ??= []).push({ id: r.id, nombre: r.nombre, orden: r.orden, ejercicios });
  }
  return porFecha;
}

/**
 * Equivalente admin de `getHistorialEjercicios` (lib/rutinas.ts): los
 * récords reales del alumno (mejor peso por ejercicio, a partir de las
 * sesiones que registró desde su propia app), con `supabaseAdmin`.
 */
export async function obtenerHistorialEjerciciosAlumno(alumnoId: string): Promise<HistorialEjercicio[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("sesiones")
    .select(
      "fecha, sesion_ejercicios(ejercicio_id, ejercicios(nombre), sesion_series(numero_serie, peso, repeticiones))",
    )
    .eq("alumno_id", alumnoId)
    .order("fecha", { ascending: false });

  type Row = {
    fecha: string;
    sesion_ejercicios: {
      ejercicio_id: string;
      ejercicios: { nombre: string } | { nombre: string }[] | null;
      sesion_series: { numero_serie: number; peso: number; repeticiones: number }[] | null;
    }[];
  };

  const porEjercicio = new Map<string, HistorialEjercicio>();

  for (const row of (data ?? []) as Row[]) {
    for (const se of row.sesion_ejercicios ?? []) {
      const series = (se.sesion_series ?? [])
        .map((ss) => ({ numeroSerie: ss.numero_serie, peso: Number(ss.peso), repeticiones: ss.repeticiones }))
        .sort((a, b) => a.numeroSerie - b.numeroSerie);
      if (series.length === 0) continue;

      const ejercicio = Array.isArray(se.ejercicios) ? se.ejercicios[0] : se.ejercicios;
      const nombre = ejercicio?.nombre ?? "Ejercicio";
      const maxSerie = Math.max(...series.map((s) => s.peso));

      const entrada = porEjercicio.get(se.ejercicio_id);
      if (entrada) {
        entrada.sesiones.push({ fecha: row.fecha, series });
        entrada.mejorPeso = Math.max(entrada.mejorPeso, maxSerie);
      } else {
        porEjercicio.set(se.ejercicio_id, {
          ejercicioId: se.ejercicio_id,
          nombre,
          mejorPeso: maxSerie,
          sesiones: [{ fecha: row.fecha, series }],
        });
      }
    }
  }

  return Array.from(porEjercicio.values());
}
