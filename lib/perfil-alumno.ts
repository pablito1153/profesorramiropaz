import "server-only";
import { createClient } from "./supabase/server";
import { supabaseAdmin } from "./supabase/admin";

import type { DiasEntrenamientoActual, LimitacionFisica, NivelEntrenamiento } from "./cuestionario";

export type { DiasEntrenamientoActual, LimitacionFisica, NivelEntrenamiento };

export type PerfilAlumno = {
  fechaNacimiento: string;
  peso: number;
  altura: number;
  condicionMedica: boolean;
  condicionMedicaDetalle: string | null;
  lesion: boolean;
  lesionDetalle: string | null;
  /** Una o varias; "ninguna" siempre va sola. */
  limitacionesFisicas: LimitacionFisica[];
  limitacionFisicaOtro: string | null;
  nivelEntrenamiento: NivelEntrenamiento;
  diasEntrenamientoActual: DiasEntrenamientoActual;
  estadoFisico: number;
  calidadSueno: number;
  nivelEnergia: number;
  objetivos: string;
  diasDeseados: number;
  horasDeseadas: number;
  comentariosAdicionales: string | null;
  completadoEn: string;
  actualizadoEn: string;
};

type FilaPerfil = {
  fecha_nacimiento: string;
  peso: number;
  altura: number;
  condicion_medica: boolean;
  condicion_medica_detalle: string | null;
  lesion: boolean;
  lesion_detalle: string | null;
  limitaciones_fisicas: LimitacionFisica[];
  limitacion_fisica_otro: string | null;
  nivel_entrenamiento: NivelEntrenamiento;
  dias_entrenamiento_actual: DiasEntrenamientoActual;
  estado_fisico: number;
  calidad_sueno: number;
  nivel_energia: number;
  objetivos: string;
  dias_deseados: number;
  horas_deseadas: number;
  comentarios_adicionales: string | null;
  completado_at: string;
  updated_at: string;
};

const COLUMNAS =
  "fecha_nacimiento, peso, altura, condicion_medica, condicion_medica_detalle, lesion, lesion_detalle, " +
  "limitaciones_fisicas, limitacion_fisica_otro, nivel_entrenamiento, dias_entrenamiento_actual, estado_fisico, " +
  "calidad_sueno, nivel_energia, objetivos, dias_deseados, horas_deseadas, comentarios_adicionales, completado_at, updated_at";

function mapear(fila: FilaPerfil): PerfilAlumno {
  return {
    fechaNacimiento: fila.fecha_nacimiento,
    peso: Number(fila.peso),
    altura: Number(fila.altura),
    condicionMedica: fila.condicion_medica,
    condicionMedicaDetalle: fila.condicion_medica_detalle,
    lesion: fila.lesion,
    lesionDetalle: fila.lesion_detalle,
    limitacionesFisicas: fila.limitaciones_fisicas,
    limitacionFisicaOtro: fila.limitacion_fisica_otro,
    nivelEntrenamiento: fila.nivel_entrenamiento,
    diasEntrenamientoActual: fila.dias_entrenamiento_actual,
    estadoFisico: fila.estado_fisico,
    calidadSueno: fila.calidad_sueno,
    nivelEnergia: fila.nivel_energia,
    objetivos: fila.objetivos,
    diasDeseados: fila.dias_deseados,
    horasDeseadas: Number(fila.horas_deseadas),
    comentariosAdicionales: fila.comentarios_adicionales,
    completadoEn: fila.completado_at,
    actualizadoEn: fila.updated_at,
  };
}

/** El perfil (cuestionario inicial) del alumno logueado, o null si todavía no lo completó. */
export async function getPerfilAlumno(alumnoId: string): Promise<PerfilAlumno | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("alumno_perfiles")
    .select(COLUMNAS)
    .eq("alumno_id", alumnoId)
    .maybeSingle();

  return data ? mapear(data as unknown as FilaPerfil) : null;
}

/** Mismo perfil, para el panel de admin (ignora RLS con la clave service_role). */
export async function getPerfilAlumnoAdmin(alumnoId: string): Promise<PerfilAlumno | null> {
  if (!supabaseAdmin) return null;

  const { data } = await supabaseAdmin
    .from("alumno_perfiles")
    .select(COLUMNAS)
    .eq("alumno_id", alumnoId)
    .maybeSingle();

  return data ? mapear(data as unknown as FilaPerfil) : null;
}
