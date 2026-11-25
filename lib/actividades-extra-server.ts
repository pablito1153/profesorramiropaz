import "server-only";
import { cantidadDeSeries } from "./drop-set";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";
import { etiquetaSesion, type ActividadExtra, type ActividadFija } from "./actividades-extra";
import { fechaISODesdeTimestamp } from "./fecha";

/**
 * Lecturas de actividades extra y de las rutinas completadas que se muestran
 * al lado. El alumno lee con el cliente de su sesión (la RLS decide qué ve);
 * el panel del profe lee con la service role, después de verificar que es
 * admin, como el resto de la ficha del alumno.
 *
 * Antes de leer, las actividades fijas del alumno anotan los días que
 * llegaron desde la última vez (función `anotar_actividades_fijas` de la
 * base). Así no hace falta un cron: lo que se muestra siempre está al día.
 */

type FilaActividad = {
  id: string;
  fecha: string;
  tipo: string;
  nombre: string | null;
  duracion_minutos: number;
  intensidad: number;
  notas: string | null;
  actividad_fija_id: string | null;
};

const COLUMNAS = "id, fecha, tipo, nombre, duracion_minutos, intensidad, notas, actividad_fija_id";

function aActividad(fila: FilaActividad): ActividadExtra {
  return {
    id: fila.id,
    fecha: fila.fecha,
    tipo: fila.tipo,
    nombre: fila.nombre,
    duracionMinutos: fila.duracion_minutos,
    intensidad: fila.intensidad,
    notas: fila.notas,
    actividadFijaId: fila.actividad_fija_id,
  };
}

/**
 * Anota los días pendientes de las actividades fijas de un alumno. Va con la
 * service role (la función no tiene permiso para alumnos): quien llama ya
 * sabe quién es el alumno, por su sesión o porque verificó que es admin. Si
 * falla, se lee igual lo que haya.
 */
async function anotarActividadesFijas(alumnoId: string): Promise<void> {
  if (!supabaseAdmin) return;
  const { error } = await supabaseAdmin.rpc("anotar_actividades_fijas", { p_alumno_id: alumnoId });
  if (error) console.error("[actividades] anotar fijas:", error.message);
}

async function listar(cliente: SupabaseClient, alumnoId: string, desdeISO: string | null): Promise<ActividadExtra[]> {
  let consulta = cliente.from("actividades_extra").select(COLUMNAS).eq("alumno_id", alumnoId);
  if (desdeISO) consulta = consulta.gte("fecha", desdeISO);
  const { data, error } = await consulta.order("fecha", { ascending: false }).order("created_at", { ascending: false });
  if (error) {
    console.error("[actividades] listar:", error.message);
    return [];
  }
  return ((data ?? []) as FilaActividad[]).map(aActividad);
}

/** Las actividades del alumno logueado desde `desdeISO` (inclusive; null = todas), la más reciente primero. */
export async function listarActividadesAlumno(desdeISO: string | null): Promise<ActividadExtra[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  await anotarActividadesFijas(user.id);
  return listar(supabase, user.id, desdeISO);
}

/** Lo mismo para el panel del profe. Quien llama ya verificó que es admin. */
export async function listarActividadesParaProfe(alumnoId: string, desdeISO: string): Promise<ActividadExtra[]> {
  if (!supabaseAdmin) return [];
  await anotarActividadesFijas(alumnoId);
  return listar(supabaseAdmin, alumnoId, desdeISO);
}

type FilaFija = {
  id: string;
  tipo: string;
  nombre: string | null;
  dias_semana: number[];
  duracion_minutos: number;
  intensidad: number;
};

async function listarFijas(cliente: SupabaseClient, alumnoId: string): Promise<ActividadFija[]> {
  const { data, error } = await cliente
    .from("actividades_fijas")
    .select("id, tipo, nombre, dias_semana, duracion_minutos, intensidad")
    .eq("alumno_id", alumnoId)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("[actividades] fijas:", error.message);
    return [];
  }
  return ((data ?? []) as FilaFija[]).map((f) => ({
    id: f.id,
    tipo: f.tipo,
    nombre: f.nombre,
    diasSemana: [...f.dias_semana].sort((a, b) => a - b),
    duracionMinutos: f.duracion_minutos,
    intensidad: f.intensidad,
  }));
}

/** Las actividades fijas del alumno logueado, en el orden en que las creó. */
export async function listarActividadesFijasAlumno(): Promise<ActividadFija[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  return listarFijas(supabase, user.id);
}

/** Lo mismo para el panel del profe. Quien llama ya verificó que es admin. */
export async function listarActividadesFijasParaProfe(alumnoId: string): Promise<ActividadFija[]> {
  if (!supabaseAdmin) return [];
  return listarFijas(supabaseAdmin, alumnoId);
}

export type SesionReciente = {
  id: string;
  fecha: string;
  etiqueta: string;
  /** Lo que marcó el cronómetro de la sesión; null si no lo usó. */
  duracionSegundos: number | null;
  /** Ejercicios que registró ese día, en el orden en que se guardaron. */
  ejercicios: { nombre: string; series: number }[];
};

type Uno<T> = T | T[] | null;
type FilaSesion = {
  id: string;
  created_at: string;
  duracion_segundos: number | null;
  dia: Uno<{ numero_semana: number; numero_dia: number; nombre: string | null }>;
  sesion_ejercicios: { ejercicios: Uno<{ nombre: string }>; sesion_series: { numero_serie: number }[] | null }[] | null;
};

const primero = <T,>(valor: Uno<T>): T | null => (Array.isArray(valor) ? (valor[0] ?? null) : valor);

/**
 * Rutinas completadas desde `desdeISO` (día argentino; null = todo el
 * historial), con el nombre del día, la duración y los ejercicios, para
 * mostrarlas junto a las actividades extra. Es la única lectura de sesiones
 * del calendario de Historial. `comoProfe` usa la service role; si no, el
 * cliente de la sesión del alumno.
 */
export async function listarSesionesRecientes(
  alumnoId: string,
  desdeISO: string | null,
  comoProfe: boolean,
): Promise<SesionReciente[]> {
  const cliente = comoProfe ? supabaseAdmin : await createClient();
  if (!cliente) return [];
  let consulta = cliente
    .from("sesiones")
    .select(
      "id, created_at, duracion_segundos, dia:entrenamiento_dias(numero_semana, numero_dia, nombre), sesion_ejercicios(ejercicios(nombre), sesion_series(numero_serie))",
    )
    .eq("alumno_id", alumnoId);
  if (desdeISO) consulta = consulta.gte("created_at", `${desdeISO}T00:00:00-03:00`);
  const { data, error } = await consulta.order("created_at", { ascending: false });
  if (error) {
    console.error("[actividades] sesiones:", error.message);
    return [];
  }
  return ((data ?? []) as FilaSesion[]).map((fila) => {
    const dia = primero(fila.dia);
    return {
      id: fila.id,
      fecha: fechaISODesdeTimestamp(fila.created_at),
      etiqueta: etiquetaSesion(
        dia ? { numeroSemana: dia.numero_semana, numeroDia: dia.numero_dia, nombre: dia.nombre } : null,
      ),
      duracionSegundos: fila.duracion_segundos,
      ejercicios: (fila.sesion_ejercicios ?? []).map((se) => ({
        nombre: primero(se.ejercicios)?.nombre ?? "Ejercicio",
        // Las bajadas de un drop set comparten numero_serie: cuentan como una serie.
        series: cantidadDeSeries((se.sesion_series ?? []).map((s) => ({ numeroSerie: s.numero_serie }))),
      })),
    };
  });
}
