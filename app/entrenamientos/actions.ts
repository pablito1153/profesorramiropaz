"use server";

import { revalidatePath } from "next/cache";
import { getAlumnoActual } from "@/lib/alumnos";
import { createClient } from "@/lib/supabase/server";
import { hoyArgentina, numeroSemanaActiva } from "@/lib/fecha";
import type { TipoMedida, UnidadTiempo } from "@/lib/repeticiones";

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

/**
 * Guarda el registro de un día de entrenamiento: crea la sesión y carga
 * peso/repeticiones reales por ejercicio y serie. Los campos vienen
 * nombrados `ejercicio-<rutinaEjercicioId>` y
 * `peso|reps-<rutinaEjercicioId>-<numeroSerie>` (ver RegistrarEntrenamiento).
 *
 * Un día ya completado no se puede volver a guardar: es un insert, no un
 * upsert. La unique constraint en sesiones.dia_id es la última línea de
 * defensa si dos pestañas mandan el mismo día a la vez.
 */
export async function guardarSesionAction(
  _state: GuardarSesionState,
  formData: FormData,
): Promise<GuardarSesionState> {
  const diaId = String(formData.get("diaId") ?? "");
  if (!diaId) {
    return { ok: false, error: "Falta el día de entrenamiento." };
  }

  const ejercicioIds = new Map<string, string>();
  const seriesPorEjercicio = new Map<string, SerieForm[]>();
  const rpePorEjercicio = new Map<string, number>();
  const comentarioPorEjercicio = new Map<string, string>();
  const porLadoPorEjercicio = new Map<string, boolean>();
  const tipoMedidaPorEjercicio = new Map<string, TipoMedida>();
  const unidadTiempoPorEjercicio = new Map<string, UnidadTiempo>();
  const sinPesoPorEjercicio = new Map<string, boolean>();
  const alFalloPorEjercicio = new Map<string, boolean>();

  for (const [key, value] of formData.entries()) {
    const matchEjercicio = key.match(/^ejercicio-(.+)$/);
    if (matchEjercicio) {
      ejercicioIds.set(matchEjercicio[1], String(value));
      continue;
    }

    const matchPorLado = key.match(/^porLado-(.+)$/);
    if (matchPorLado) {
      porLadoPorEjercicio.set(matchPorLado[1], String(value) === "1");
      continue;
    }

    const matchTipoMedida = key.match(/^tipoMedida-(.+)$/);
    if (matchTipoMedida) {
      tipoMedidaPorEjercicio.set(matchTipoMedida[1], String(value) === "tiempo" ? "tiempo" : "repeticiones");
      continue;
    }

    const matchUnidadTiempo = key.match(/^unidadTiempo-(.+)$/);
    if (matchUnidadTiempo) {
      unidadTiempoPorEjercicio.set(matchUnidadTiempo[1], String(value) === "minutos" ? "minutos" : "segundos");
      continue;
    }

    const matchSinPeso = key.match(/^sinPeso-(.+)$/);
    if (matchSinPeso) {
      sinPesoPorEjercicio.set(matchSinPeso[1], String(value) === "1");
      continue;
    }

    const matchAlFallo = key.match(/^alFallo-(.+)$/);
    if (matchAlFallo) {
      alFalloPorEjercicio.set(matchAlFallo[1], String(value) === "1");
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
      // Solo se guardan las series que el alumno realmente cargó: dejar un
      // peso o una serie entera en blanco ya no bloquea terminar el
      // entrenamiento, simplemente esa serie no se registra. `repeticiones`
      // filtra en > 0 porque así lo exige el check de sesion_series en la
      // base (`peso` sí admite 0).
      series: series.filter((s) => s.repeticiones > 0).sort((a, b) => a.numeroSerie - b.numeroSerie),
      rpe: rpePorEjercicio.get(rutinaEjercicioId) ?? null,
      comentario: comentarioPorEjercicio.get(rutinaEjercicioId) || null,
      // Copiado del plan al momento de guardar, no re-leído después: ver
      // "Global Constraints" en el plan de implementación (rutina_ejercicio_id
      // se pone en NULL cuando esa fila se borra/reemplaza en una semana futura).
      porLado: porLadoPorEjercicio.get(rutinaEjercicioId) ?? false,
      tipoMedida: tipoMedidaPorEjercicio.get(rutinaEjercicioId) ?? "repeticiones",
      unidadTiempo: unidadTiempoPorEjercicio.get(rutinaEjercicioId) ?? "segundos",
      sinPeso: sinPesoPorEjercicio.get(rutinaEjercicioId) ?? false,
      alFallo: alFalloPorEjercicio.get(rutinaEjercicioId) ?? false,
    }))
    .filter((e) => e.ejercicioId);

  if (ejercicios.length === 0) {
    return { ok: false, error: "No hay ejercicios para terminar." };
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

  // Ownership: el día tiene que existir y pertenecer a este alumno. RLS ya lo
  // filtra (política "alumno lee sus propios dias"), así que un `maybeSingle`
  // que no encuentra nada es o bien un día ajeno, o un día fuera del período
  // de acceso vigente — mismo mensaje para no filtrar cuál de los dos es.
  const [{ data: dia }, { data: alumnoRow }] = await Promise.all([
    supabase.from("entrenamiento_dias").select("id, numero_semana").eq("id", diaId).maybeSingle(),
    supabase.from("alumnos").select("periodo_inicio").eq("id", user.id).maybeSingle(),
  ]);
  if (!dia) {
    return { ok: false, error: "Ese día no está disponible." };
  }
  if (!alumnoRow?.periodo_inicio) {
    return { ok: false, error: "Tu profe todavía no definió la fecha de inicio de tu ciclo." };
  }

  // Solo se puede completar un día de la semana activa (calculada a partir de
  // periodo_inicio y hoy): una semana ya vencida quedó cerrada para siempre,
  // y una futura todavía no llegó. Mismo mensaje genérico para ambos casos,
  // igual que el chequeo de pertenencia de arriba.
  const semanaActiva = numeroSemanaActiva(alumnoRow.periodo_inicio, hoyArgentina());
  if (dia.numero_semana !== semanaActiva) {
    return { ok: false, error: "Ese día ya no está disponible." };
  }

  // A diferencia del modelo viejo, un día ya completado no se puede volver a
  // guardar: es un insert, no un upsert. La unique constraint en
  // sesiones.dia_id es la última línea de defensa si dos pestañas mandan el
  // mismo día a la vez.
  const { data: sesion, error: errorSesion } = await supabase
    .from("sesiones")
    .insert({ alumno_id: user.id, dia_id: diaId, comentario: comentarioSesion })
    .select("id")
    .single();
  if (errorSesion) {
    if (errorSesion.code === "23505") {
      return { ok: false, error: "Este día ya fue completado." };
    }
    return { ok: false, error: "No se pudo guardar el entrenamiento." };
  }

  for (const ejercicio of ejercicios) {
    const { data: sesionEjercicio, error: errorEjercicio } = await supabase
      .from("sesion_ejercicios")
      .insert({
        sesion_id: sesion.id,
        ejercicio_id: ejercicio.ejercicioId,
        rutina_ejercicio_id: ejercicio.rutinaEjercicioId,
        rpe: ejercicio.rpe,
        comentario: ejercicio.comentario,
        por_lado: ejercicio.porLado,
        tipo_medida: ejercicio.tipoMedida,
        unidad_tiempo: ejercicio.unidadTiempo,
        sin_peso: ejercicio.sinPeso,
        al_fallo: ejercicio.alFallo,
      })
      .select("id")
      .single();
    if (errorEjercicio || !sesionEjercicio) {
      // El insert de `sesiones` ya actuó como lock del día: si lo dejamos así,
      // el alumno queda trabado con un día a medio cargar y sin forma de
      // reintentar (sólo el profe "reabriendo" el día, que además borra lo
      // poco que se llegó a guardar). Mejor deshacer ese lock acá: el fallo
      // deja de ser autobloqueante y el alumno puede simplemente reintentar.
      // Best-effort: si el delete en sí falla, igual devolvemos el error
      // original, no el de limpieza.
      await supabase.from("sesiones").delete().eq("id", sesion.id);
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
      await supabase.from("sesiones").delete().eq("id", sesion.id);
      return { ok: false, error: "No se pudieron guardar las series." };
    }
  }

  revalidatePath("/entrenamientos");
  return { ok: true };
}
