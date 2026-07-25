"use server";

import { revalidatePath } from "next/cache";
import { getAlumnoActual } from "@/lib/alumnos";
import { getDetalleSemana, getSemana } from "@/lib/rutinas";
import { createClient } from "@/lib/supabase/server";

export type CambiarPasswordState = { ok: true } | { ok: false; error: string } | undefined;

export async function cambiarPassword(
  _state: CambiarPasswordState,
  formData: FormData,
): Promise<CambiarPasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirmar = String(formData.get("confirmar") ?? "");

  if (password.length < 8) {
    return { ok: false, error: "La contraseña tiene que tener al menos 8 caracteres." };
  }
  if (password !== confirmar) {
    return { ok: false, error: "Las contraseñas no coinciden." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado." };
  }

  // updateUser() actúa sobre el usuario de la sesión actual (la cookie ya
  // probó su identidad al loguearse), no hace falta pedir la contraseña vieja.
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { ok: false, error: "No pudimos cambiar la contraseña. Probá de nuevo." };
  }

  return { ok: true };
}

export type GuardarSesionState =
  | { ok: true }
  | { ok: false; error: string }
  | undefined;

type SerieForm = { numeroSerie: number; peso: number; repeticiones: number };

function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Guarda (o reemplaza) el registro de un día de entrenamiento: crea la
 * sesión si no existía y carga peso/repeticiones reales por ejercicio y
 * serie. Los campos vienen nombrados `ejercicio-<rutinaEjercicioId>` y
 * `peso|reps-<rutinaEjercicioId>-<numeroSerie>` (ver RegistrarEntrenamiento).
 *
 * Solo se puede cargar el día de hoy. Ayer y mañana son de solo lectura
 * (ver PlanSoloLectura). Se revalida acá, no solo en la UI, para que no se
 * pueda pisar un día ajeno mandando el form a mano.
 */
export async function guardarSesionAction(
  _state: GuardarSesionState,
  formData: FormData,
): Promise<GuardarSesionState> {
  const fecha = String(formData.get("fecha") ?? "");
  if (!fecha) {
    return { ok: false, error: "Falta la fecha del entrenamiento." };
  }
  if (fecha !== fechaISO(new Date())) {
    return { ok: false, error: "Solo podés cargar el entrenamiento del día de hoy." };
  }

  const ejercicioIds = new Map<string, string>();
  const seriesPorEjercicio = new Map<string, SerieForm[]>();
  const rpePorEjercicio = new Map<string, number>();
  const comentarioPorEjercicio = new Map<string, string>();

  for (const [key, value] of formData.entries()) {
    const matchEjercicio = key.match(/^ejercicio-(.+)$/);
    if (matchEjercicio) {
      ejercicioIds.set(matchEjercicio[1], String(value));
      continue;
    }

    const matchSerie = key.match(/^(peso|reps)-(.+)-(\d+)$/);
    if (matchSerie) {
      const [, tipo, rutinaEjercicioId, numeroSerieStr] = matchSerie;
      const numeroSerie = Number(numeroSerieStr);
      const lista = seriesPorEjercicio.get(rutinaEjercicioId) ?? [];
      let entry = lista.find((s) => s.numeroSerie === numeroSerie);
      if (!entry) {
        entry = { numeroSerie, peso: 0, repeticiones: 0 };
        lista.push(entry);
      }
      if (tipo === "peso") entry.peso = Number(value) || 0;
      else entry.repeticiones = Number(value) || 0;
      seriesPorEjercicio.set(rutinaEjercicioId, lista);
      continue;
    }

    const matchRpe = key.match(/^rpe-(.+)$/);
    if (matchRpe) {
      const rpe = Number(value);
      if (rpe >= 1 && rpe <= 10) rpePorEjercicio.set(matchRpe[1], rpe);
      continue;
    }

    const matchComentario = key.match(/^comentario-(.+)$/);
    if (matchComentario) {
      comentarioPorEjercicio.set(matchComentario[1], String(value).trim());
    }
  }

  const comentarioSesion = String(formData.get("comentarioSesion") ?? "").trim() || null;

  const ejercicios = Array.from(seriesPorEjercicio.entries())
    .map(([rutinaEjercicioId, series]) => ({
      rutinaEjercicioId,
      ejercicioId: ejercicioIds.get(rutinaEjercicioId),
      series: series.sort((a, b) => a.numeroSerie - b.numeroSerie),
      rpe: rpePorEjercicio.get(rutinaEjercicioId) ?? null,
      comentario: comentarioPorEjercicio.get(rutinaEjercicioId) || null,
    }))
    .filter((e) => e.ejercicioId);

  if (ejercicios.length === 0) {
    return { ok: false, error: "No hay ejercicios para terminar." };
  }

  // Para que el día cuente como completado (y se pinte de verde en la
  // semana y en el calendario de actividad), tiene que estar TODO cargado:
  // ningún peso o repetición en blanco. Nada de guardar parcial acá.
  const faltaCompletar = ejercicios.some(
    (e) => e.series.length === 0 || e.series.some((s) => !(s.peso > 0 && s.repeticiones > 0)),
  );
  if (faltaCompletar) {
    return { ok: false, error: "Completá todos los pesos y repeticiones antes de terminar el entrenamiento." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "El login todavía no está configurado." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };
  }

  const { data: sesion, error: errorSesion } = await supabase
    .from("sesiones")
    .upsert({ alumno_id: user.id, fecha, comentario: comentarioSesion }, { onConflict: "alumno_id,fecha" })
    .select("id")
    .single();
  if (errorSesion || !sesion) {
    return { ok: false, error: "No se pudo guardar el entrenamiento." };
  }

  // Reemplaza lo cargado antes para este día (permite editar/corregir).
  // sesion_series se borra en cascada al borrar sesion_ejercicios.
  await supabase.from("sesion_ejercicios").delete().eq("sesion_id", sesion.id);

  for (const ejercicio of ejercicios) {
    const { data: sesionEjercicio, error: errorEjercicio } = await supabase
      .from("sesion_ejercicios")
      .insert({
        sesion_id: sesion.id,
        ejercicio_id: ejercicio.ejercicioId,
        rutina_ejercicio_id: ejercicio.rutinaEjercicioId,
        rpe: ejercicio.rpe,
        comentario: ejercicio.comentario,
      })
      .select("id")
      .single();
    if (errorEjercicio || !sesionEjercicio) {
      return { ok: false, error: "No se pudo guardar uno de los ejercicios." };
    }

    const { error: errorSeries } = await supabase.from("sesion_series").insert(
      ejercicio.series.map((s) => ({
        sesion_ejercicio_id: sesionEjercicio.id,
        numero_serie: s.numeroSerie,
        peso: s.peso,
        repeticiones: s.repeticiones,
      })),
    );
    if (errorSeries) {
      return { ok: false, error: "No se pudieron guardar las series." };
    }
  }

  revalidatePath("/entrenamientos");
  return { ok: true };
}

/** Semana + plan/sesiones de esa semana, para navegar a otra semana desde el cliente. */
export async function obtenerSemanaAction(fechaReferencia: string) {
  const alumno = await getAlumnoActual();
  if (!alumno) return null;

  const semana = await getSemana(alumno.id, fechaReferencia, alumno.periodoInicio, alumno.periodoFin);
  const { planPorFecha, sesionesPorFecha } = await getDetalleSemana(
    alumno.id,
    semana.map((d) => d.fecha),
  );

  return { semana, planPorFecha, sesionesPorFecha };
}
