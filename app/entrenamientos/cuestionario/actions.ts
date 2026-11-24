"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { validarCuestionario, type ErroresCuestionario } from "@/lib/cuestionario";
import { medicionEnRango } from "@/lib/imc";
import { createClient } from "@/lib/supabase/server";

export type GuardarPerfilState =
  | { ok: false; error: string; errores?: ErroresCuestionario }
  | undefined;

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function escala(formData: FormData, campo: string): number | null {
  const valor = texto(formData, campo);
  return valor ? Number(valor) : null;
}

function siNo(formData: FormData, campo: string): boolean | null {
  const valor = texto(formData, campo);
  if (valor === "si") return true;
  if (valor === "no") return false;
  return null;
}

/**
 * Guarda (crea o actualiza) el cuestionario inicial del alumno. Es
 * atómico: todo o nada, como guardarSesionAction en /entrenamientos. Un
 * upsert por alumno_id: si ya existía, `completado_at` no se toca (queda
 * la fecha de la primera vez que lo completó), pero si es la primera vez
 * el default de la columna lo fija en el INSERT.
 *
 * Valida con las mismas reglas que el formulario (lib/cuestionario.ts). Si
 * algo no pasa, devuelve los errores por pregunta: el formulario salta al
 * paso de la primera y la marca.
 */
export async function guardarPerfilAction(
  _state: GuardarPerfilState,
  formData: FormData,
): Promise<GuardarPerfilState> {
  const alumno = await getAlumnoActual();
  if (!alumno) {
    return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };
  }
  if (!alumno.activo) {
    return { ok: false, error: "Tu acceso fue desactivado. Consultá con el profe." };
  }

  const validacion = validarCuestionario({
    nacimientoDia: texto(formData, "nacimientoDia"),
    nacimientoMes: texto(formData, "nacimientoMes"),
    nacimientoAnio: texto(formData, "nacimientoAnio"),
    peso: texto(formData, "peso"),
    altura: texto(formData, "altura"),
    condicionMedica: siNo(formData, "condicionMedica"),
    condicionMedicaDetalle: texto(formData, "condicionMedicaDetalle"),
    lesion: siNo(formData, "lesion"),
    lesionDetalle: texto(formData, "lesionDetalle"),
    limitaciones: formData.getAll("limitaciones").map((v) => String(v)),
    limitacionFisicaOtro: texto(formData, "limitacionFisicaOtro"),
    nivelEntrenamiento: texto(formData, "nivelEntrenamiento"),
    diasEntrenamientoActual: texto(formData, "diasEntrenamientoActual"),
    estadoFisico: escala(formData, "estadoFisico"),
    calidadSueno: escala(formData, "calidadSueno"),
    nivelEnergia: escala(formData, "nivelEnergia"),
    objetivos: texto(formData, "objetivos"),
    diasDeseados: texto(formData, "diasDeseados"),
    horasDeseadas: texto(formData, "horasDeseadas"),
    comentariosAdicionales: texto(formData, "comentariosAdicionales"),
  });

  if (!validacion.ok) {
    const [primero] = Object.values(validacion.errores);
    return { ok: false, error: primero ?? "Revisá tus respuestas.", errores: validacion.errores };
  }
  const d = validacion.datos;

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado." };
  }

  const { error } = await supabase.from("alumno_perfiles").upsert(
    {
      alumno_id: alumno.id,
      fecha_nacimiento: d.fechaNacimiento,
      peso: d.peso,
      altura: d.altura,
      condicion_medica: d.condicionMedica,
      condicion_medica_detalle: d.condicionMedicaDetalle,
      lesion: d.lesion,
      lesion_detalle: d.lesionDetalle,
      limitaciones_fisicas: d.limitaciones,
      // Columna vieja (texto), viva sólo por compatibilidad hasta borrarla:
      // ver supabase/migrations/20261124120000_limitaciones_fisicas_multiples.sql.
      limitacion_fisica: d.limitaciones[0],
      limitacion_fisica_otro: d.limitacionFisicaOtro,
      nivel_entrenamiento: d.nivelEntrenamiento,
      dias_entrenamiento_actual: d.diasEntrenamientoActual,
      estado_fisico: d.estadoFisico,
      calidad_sueno: d.calidadSueno,
      nivel_energia: d.nivelEnergia,
      objetivos: d.objetivos,
      dias_deseados: d.diasDeseados,
      horas_deseadas: d.horasDeseadas,
      comentarios_adicionales: d.comentariosAdicionales,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "alumno_id" },
  );

  if (error) {
    return { ok: false, error: "No se pudo guardar. Probá de nuevo." };
  }

  await crearImcInicialSiFalta(supabase, alumno.id, d.peso, d.altura);

  revalidatePath("/entrenamientos");
  revalidatePath("/entrenamientos/perfil");
  revalidatePath("/nutricion");
  // Desde el perfil se vuelve al perfil, con el aviso de guardado; el primer
  // ingreso (y cualquier otro valor) sigue yendo al entrenamiento.
  redirect(texto(formData, "volver") === "perfil" ? "/entrenamientos/perfil?guardado=cuestionario" : "/entrenamientos");
}

/**
 * El peso y la altura del cuestionario sirven de IMC inicial: si el alumno
 * todavía no tiene ninguna medición, se crea la primera con esos datos, así
 * Nutrición muestra su IMC desde el arranque. Si ya tiene alguna no se toca:
 * de ahí en más el seguimiento se hace desde Nutrición ("Actualizar datos"),
 * y editar el cuestionario no le suma filas al historial.
 *
 * Nunca hace fallar el cuestionario, que ya se guardó: si los valores están
 * fuera de rango para una medición (ej. la altura en metros) o el insert
 * falla, el alumno simplemente arranca sin IMC y lo carga desde Nutrición.
 */
async function crearImcInicialSiFalta(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  alumnoId: string,
  pesoKg: number,
  alturaCm: number,
) {
  if (!medicionEnRango(pesoKg, alturaCm)) return;

  const { count, error: errorConteo } = await supabase
    .from("nutricion_mediciones_imc")
    .select("id", { count: "exact", head: true })
    .eq("alumno_id", alumnoId);
  if (errorConteo || count === null || count > 0) return;

  const { error } = await supabase
    .from("nutricion_mediciones_imc")
    .insert({ alumno_id: alumnoId, peso_kg: pesoKg, altura_cm: alturaCm });
  if (error) console.error("[cuestionario] IMC inicial:", error.message);
}
