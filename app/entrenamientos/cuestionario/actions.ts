"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAlumnoActual } from "@/lib/alumnos";
import { componerFechaNacimiento } from "@/lib/fecha";
import { medicionEnRango } from "@/lib/imc";
import { leerDecimal } from "@/lib/numero";
import { createClient } from "@/lib/supabase/server";

export type GuardarPerfilState = { ok: false; error: string } | undefined;

const LIMITACIONES = new Set(["ninguna", "rigidez", "articular", "fatiga"]);
const NIVELES = new Set(["principiante", "intermedio", "avanzado", "retomando"]);
const DIAS_ACTUAL = new Set(["uno_dos", "tres_cuatro", "cinco_mas", "no_entrena"]);

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function numero(formData: FormData, campo: string): number | null {
  const valor = texto(formData, campo);
  if (!valor) return null;
  const n = leerDecimal(valor);
  return n !== null && Number.isFinite(n) ? n : null;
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

  // La fecha llega partida en tres campos (ver CuestionarioForm) y se arma acá,
  // con el mismo helper que usa el formulario: el cliente avisa, pero el que
  // decide si la fecha existe es el servidor.
  const fechaNacimiento = componerFechaNacimiento(
    texto(formData, "nacimientoDia"),
    texto(formData, "nacimientoMes"),
    texto(formData, "nacimientoAnio"),
  );
  const peso = numero(formData, "peso");
  const altura = numero(formData, "altura");
  const condicionMedica = siNo(formData, "condicionMedica");
  const condicionMedicaDetalle = texto(formData, "condicionMedicaDetalle");
  const lesion = siNo(formData, "lesion");
  const lesionDetalle = texto(formData, "lesionDetalle");
  const limitacionFisica = texto(formData, "limitacionFisica");
  const limitacionFisicaOtro = texto(formData, "limitacionFisicaOtro");
  const nivelEntrenamiento = texto(formData, "nivelEntrenamiento");
  const diasEntrenamientoActual = texto(formData, "diasEntrenamientoActual");
  const estadoFisico = numero(formData, "estadoFisico");
  const calidadSueno = numero(formData, "calidadSueno");
  const nivelEnergia = numero(formData, "nivelEnergia");
  const objetivos = texto(formData, "objetivos");
  const diasDeseados = numero(formData, "diasDeseados");
  const horasDeseadas = numero(formData, "horasDeseadas");
  const comentariosAdicionales = texto(formData, "comentariosAdicionales");

  if (!fechaNacimiento) return { ok: false, error: "Revisá tu fecha de nacimiento: esa fecha no existe." };
  if (!peso || peso <= 0) return { ok: false, error: "Falta tu peso." };
  if (!altura || altura <= 0) return { ok: false, error: "Falta tu altura." };
  if (condicionMedica === null) {
    return { ok: false, error: "Contanos si tenés alguna enfermedad o condición médica diagnosticada." };
  }
  if (condicionMedica && !condicionMedicaDetalle) {
    return { ok: false, error: "Contanos cuál es la condición médica." };
  }
  if (lesion === null) return { ok: false, error: "Contanos si tuviste alguna lesión." };
  if (lesion && !lesionDetalle) {
    return { ok: false, error: "Contanos cuál fue la lesión y hace cuánto." };
  }
  if (!LIMITACIONES.has(limitacionFisica)) {
    return { ok: false, error: 'Elegí una limitación física (o "Ninguna").' };
  }
  if (!NIVELES.has(nivelEntrenamiento)) {
    return { ok: false, error: "Elegí tu nivel de entrenamiento." };
  }
  if (!DIAS_ACTUAL.has(diasEntrenamientoActual)) {
    return { ok: false, error: "Elegí cuántos días entrenás actualmente." };
  }
  if (!estadoFisico || estadoFisico < 1 || estadoFisico > 10) {
    return { ok: false, error: "Falta evaluar tu estado físico." };
  }
  if (!calidadSueno || calidadSueno < 1 || calidadSueno > 10) {
    return { ok: false, error: "Falta evaluar tu calidad de sueño." };
  }
  if (!nivelEnergia || nivelEnergia < 1 || nivelEnergia > 10) {
    return { ok: false, error: "Falta evaluar tu nivel de energía." };
  }
  if (!objetivos) return { ok: false, error: "Contanos cuáles son tus objetivos." };
  if (!diasDeseados || diasDeseados < 1 || diasDeseados > 7) {
    return { ok: false, error: "Contanos cuántos días por semana te gustaría entrenar." };
  }
  if (horasDeseadas === null || horasDeseadas < 0 || horasDeseadas > 20) {
    return { ok: false, error: "Contanos cuántas horas por semana te gustaría entrenar (entre 0 y 20)." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado." };
  }

  const { error } = await supabase.from("alumno_perfiles").upsert(
    {
      alumno_id: alumno.id,
      fecha_nacimiento: fechaNacimiento,
      peso,
      altura,
      condicion_medica: condicionMedica,
      condicion_medica_detalle: condicionMedica ? condicionMedicaDetalle : null,
      lesion,
      lesion_detalle: lesion ? lesionDetalle : null,
      limitacion_fisica: limitacionFisica,
      limitacion_fisica_otro: limitacionFisicaOtro || null,
      nivel_entrenamiento: nivelEntrenamiento,
      dias_entrenamiento_actual: diasEntrenamientoActual,
      estado_fisico: estadoFisico,
      calidad_sueno: calidadSueno,
      nivel_energia: nivelEnergia,
      objetivos,
      dias_deseados: diasDeseados,
      horas_deseadas: horasDeseadas,
      comentarios_adicionales: comentariosAdicionales || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "alumno_id" },
  );

  if (error) {
    return { ok: false, error: "No se pudo guardar. Probá de nuevo." };
  }

  await crearImcInicialSiFalta(supabase, alumno.id, peso, altura);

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
