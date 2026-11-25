"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getAlumnoActual } from "@/lib/alumnos";
import { leerFicha, type Ficha } from "@/lib/fichas";
import { notificarEntrenamientoCompletado } from "@/lib/notificaciones-server";
import { VERSION_NOVEDADES } from "@/lib/novedades";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { TipoMedida, UnidadTiempo } from "@/lib/repeticiones";
import { pesoDeFila } from "@/lib/progreso";
import { compararSeries, parsearBajadas } from "@/lib/drop-set";
import { parsearDuracionSesion } from "@/lib/cronometro-sesion";
import { obtenerErrorPassword } from "@/lib/password";
import {
  filaResultado,
  leerResultadosBloques,
  type BloqueDelPlan,
  type FilaResultadoNueva,
  type Modalidad,
} from "@/lib/bloques-cronometrados";

export type CambiarPasswordState = { ok: true } | { ok: false; error: string } | undefined;

export async function cambiarPassword(
  _state: CambiarPasswordState,
  formData: FormData,
): Promise<CambiarPasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirmar = String(formData.get("confirmar") ?? "");

  const errorPassword = obtenerErrorPassword(password);
  if (errorPassword) return { ok: false, error: errorPassword };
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

/**
 * `peso` null = el alumno no lo cargó (antes de 2026-09-24 se guardaba 0 y no se podía distinguir de un 0 real).
 * `bajada`: en un drop set, cuál bajada de la serie es (1, 2…); null en una serie normal.
 */
type SerieForm = { numeroSerie: number; bajada: number | null; peso: number | null; repeticiones: number };

/**
 * Guarda el registro de un día de entrenamiento: crea la sesión y carga
 * peso/repeticiones reales por ejercicio y serie. Los campos vienen
 * nombrados `ejercicio-<rutinaEjercicioId>` y
 * `peso|reps-<rutinaEjercicioId>-<numeroSerie>` (ver RegistrarEntrenamiento);
 * en un drop set, cada bajada agrega `-b<bajada>` (ver TablaDropSet).
 *
 * Un día ya completado no se puede volver a guardar: es un insert, no un
 * upsert. La unique constraint en sesiones.dia_id es la última línea de
 * defensa si dos pestañas mandan el mismo día a la vez.
 *
 * Los bloques AMRAP/EMOM llegan como `bloque-<rutinaBloqueId>` + sus campos
 * de resultado (ver CAMPOS_RESULTADO en lib/bloques-cronometrados.ts) y se
 * guardan en `sesion_bloques`, en la misma sesión.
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
  const fichaPorEjercicio = new Map<string, Ficha>();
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

    const matchSerie = key.match(/^(peso|reps)-(.+)-(\d+)(?:-b(\d+))?$/);
    if (matchSerie) {
      const [, tipo, rutinaEjercicioId, numeroSerieStr, bajadaStr] = matchSerie;
      const numeroSerie = Number(numeroSerieStr);
      const bajada = bajadaStr === undefined ? null : Number(bajadaStr);
      const lista = seriesPorEjercicio.get(rutinaEjercicioId) ?? [];
      let entry = lista.find((s) => s.numeroSerie === numeroSerie && s.bajada === bajada);
      if (!entry) {
        entry = { numeroSerie, bajada, peso: null, repeticiones: 0 };
        lista.push(entry);
      }
      if (tipo === "peso") entry.peso = pesoDeFila(value);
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
      continue;
    }

    const matchFicha = key.match(/^ficha-(.+)$/);
    if (matchFicha) {
      const ficha = leerFicha(String(value));
      if (ficha) fichaPorEjercicio.set(matchFicha[1], ficha);
    }
  }

  const comentarioSesion = String(formData.get("comentarioSesion") ?? "").trim().slice(0, 2000) || null;
  const duracionCruda = formData.get("duracionSegundos");
  const duracionSegundos = parsearDuracionSesion(typeof duracionCruda === "string" ? duracionCruda : null);

  const ejercicios = Array.from(seriesPorEjercicio.entries())
    .map(([rutinaEjercicioId, series]) => ({
      rutinaEjercicioId,
      ejercicioId: ejercicioIds.get(rutinaEjercicioId),
      // Solo se guardan las series que el alumno realmente cargó: dejar un
      // peso o una serie entera en blanco ya no bloquea terminar el
      // entrenamiento, simplemente esa serie no se registra. `repeticiones`
      // filtra en > 0 porque así lo exige el check de sesion_series en la
      // base (`peso` sí admite 0).
      series: series.filter((s) => s.repeticiones > 0).sort(compararSeries),
      rpe: rpePorEjercicio.get(rutinaEjercicioId) ?? null,
      comentario: comentarioPorEjercicio.get(rutinaEjercicioId)?.slice(0, 1000) || null,
      ficha: fichaPorEjercicio.get(rutinaEjercicioId) ?? null,
      // Estos campos se reemplazan por los valores autoritativos del plan
      // antes de escribir. Los del formulario sólo sirven para renderizar.
      porLado: porLadoPorEjercicio.get(rutinaEjercicioId) ?? false,
      tipoMedida: tipoMedidaPorEjercicio.get(rutinaEjercicioId) ?? "repeticiones",
      unidadTiempo: unidadTiempoPorEjercicio.get(rutinaEjercicioId) ?? "segundos",
      sinPeso: sinPesoPorEjercicio.get(rutinaEjercicioId) ?? false,
      alFallo: alFalloPorEjercicio.get(rutinaEjercicioId) ?? false,
    }))
    .filter((e) => e.ejercicioId && e.series.length > 0);

  const resultadosBloques = leerResultadosBloques(formData.entries());

  if (ejercicios.length === 0 && resultadosBloques.size === 0) {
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
  //
  // Ya no se exige que el día sea de la semana en curso: las semanas pasadas y
  // futuras están abiertas y el alumno entrena cuando puede. El único límite
  // temporal es el período de acceso, que aplica la política RLS de arriba
  // (por eso no hay un chequeo de fechas duplicado acá).
  const [{ data: dia }, { data: alumnoRow }] = await Promise.all([
    supabase.from("entrenamiento_dias").select("id").eq("id", diaId).maybeSingle(),
    supabase.from("alumnos").select("periodo_inicio").eq("id", user.id).maybeSingle(),
  ]);
  if (!dia) {
    return { ok: false, error: "Ese día no está disponible." };
  }
  if (!alumnoRow?.periodo_inicio) {
    return { ok: false, error: "Tu profe todavía no definió la fecha de inicio de tu ciclo." };
  }

  type EjercicioPlan = {
    id: string;
    ejercicio_id: string;
    por_lado: boolean;
    tipo_medida: TipoMedida;
    unidad_tiempo: UnidadTiempo;
    sin_peso: boolean;
    al_fallo: boolean;
    bajadas: string | null;
  };
  type EjercicioPlanCompleto = EjercicioPlan & {
    repeticiones: string;
    orden: number;
    agrupado_con_anterior: boolean;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };
  type BloquePlan = {
    id: string;
    nombre: string;
    orden: number;
    modalidad: Modalidad;
    duracion_segundos: number | null;
    vueltas: number | null;
    rutina_ejercicios: EjercicioPlanCompleto[] | null;
  };

  // El plan del día, de la base (RLS: sólo lo del propio alumno y dentro de su
  // período). Contra esto se valida todo lo que llegó del formulario.
  const { data: bloquesPlan, error: errorPlan } = await supabase
    .from("rutina_bloques")
    .select(
      "id, nombre, orden, modalidad, duracion_segundos, vueltas, rutina_ejercicios(id, ejercicio_id, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, bajadas, repeticiones, orden, agrupado_con_anterior, ejercicios(nombre))",
    )
    .eq("dia_id", diaId);
  if (errorPlan) {
    return { ok: false, error: "No se pudo validar el plan de entrenamiento." };
  }

  const nombreDelCatalogo = (e: EjercicioPlanCompleto) =>
    (Array.isArray(e.ejercicios) ? e.ejercicios[0] : e.ejercicios)?.nombre ?? "Ejercicio";

  const planPorId = new Map<string, EjercicioPlan>();
  const bloquePorId = new Map<string, BloqueDelPlan>();
  // Bloques y ejercicios en el orden del plan, con el nombre que va adelante de
  // su comentario en la notificación al profe (ver más abajo).
  const ordenDelPlan: { id: string; nombre: string }[] = [];
  for (const bloque of ((bloquesPlan ?? []) as BloquePlan[]).slice().sort((a, b) => a.orden - b.orden)) {
    const ejerciciosDelBloque = (bloque.rutina_ejercicios ?? []).slice().sort((a, b) => a.orden - b.orden);
    for (const ejercicio of ejerciciosDelBloque) planPorId.set(ejercicio.id, ejercicio);
    ordenDelPlan.push(
      { id: bloque.id, nombre: bloque.nombre },
      ...ejerciciosDelBloque.map((e) => ({ id: e.id, nombre: nombreDelCatalogo(e) })),
    );
    bloquePorId.set(bloque.id, {
      id: bloque.id,
      nombre: bloque.nombre,
      orden: bloque.orden,
      modalidad: bloque.modalidad ?? "normal",
      duracionSegundos: bloque.duracion_segundos,
      vueltas: bloque.vueltas,
      ejercicios: ejerciciosDelBloque.map((e) => ({
        ejercicioId: e.ejercicio_id,
        nombre: nombreDelCatalogo(e),
        repeticiones: e.repeticiones,
        tipoMedida: e.tipo_medida,
        unidadTiempo: e.unidad_tiempo,
        porLado: e.por_lado,
        agrupadoConAnterior: e.agrupado_con_anterior,
      })),
    });
  }

  // Resultados de AMRAP/EMOM: cada uno tiene que ser de un bloque cronometrado
  // de ESTE día; la duración, la copia de ejercicios y la firma salen del plan.
  const filasBloques: FilaResultadoNueva[] = [];
  for (const [bloqueId, resultado] of resultadosBloques) {
    const bloque = bloquePorId.get(bloqueId);
    if (!bloque) return { ok: false, error: "El plan cambió o contiene datos inválidos. Recargá la página." };
    const fila = filaResultado(bloque, resultado);
    if ("error" in fila) return { ok: false, error: `${bloque.nombre}: ${fila.error}` };
    filasBloques.push(fila);
  }

  const ejerciciosValidados = ejercicios.map((ejercicio) => {
    const plan = planPorId.get(ejercicio.rutinaEjercicioId);
    if (!plan || plan.ejercicio_id !== ejercicio.ejercicioId) return null;
    // Drop set: toda fila es una bajada que existe en el plan; si no lo es,
    // ninguna fila puede traer bajada.
    const cantidadBajadas = parsearBajadas(plan.bajadas)?.length ?? 0;
    if (
      ejercicio.series.some((serie) =>
        cantidadBajadas === 0
          ? serie.bajada !== null
          : serie.bajada === null || !Number.isInteger(serie.bajada) || serie.bajada < 1 || serie.bajada > cantidadBajadas,
      )
    ) {
      return null;
    }
    if (
      ejercicio.series.some(
        (serie) =>
          !Number.isInteger(serie.numeroSerie) ||
          serie.numeroSerie < 1 ||
          serie.numeroSerie > 100 ||
          (serie.peso !== null && (!Number.isFinite(serie.peso) || serie.peso < 0 || serie.peso > 2000)) ||
          !Number.isFinite(serie.repeticiones) ||
          !Number.isInteger(serie.repeticiones) ||
          serie.repeticiones < 1 ||
          serie.repeticiones > 10000,
      )
    ) {
      return null;
    }
    return {
      ...ejercicio,
      ejercicioId: plan.ejercicio_id,
      porLado: plan.por_lado,
      tipoMedida: plan.tipo_medida,
      unidadTiempo: plan.unidad_tiempo,
      sinPeso: plan.sin_peso,
      alFallo: plan.al_fallo,
    };
  });

  if (ejerciciosValidados.some((ejercicio) => ejercicio === null)) {
    return { ok: false, error: "El plan cambió o contiene datos inválidos. Recargá la página." };
  }

  // A diferencia del modelo viejo, un día ya completado no se puede volver a
  // guardar: es un insert, no un upsert. La unique constraint en
  // sesiones.dia_id es la última línea de defensa si dos pestañas mandan el
  // mismo día a la vez.
  const { data: sesion, error: errorSesion } = await supabase
    .from("sesiones")
    .insert({ alumno_id: user.id, dia_id: diaId, comentario: comentarioSesion, duracion_segundos: duracionSegundos })
    .select("id")
    .single();
  if (errorSesion) {
    if (errorSesion.code === "23505") {
      return { ok: false, error: "Este día ya fue completado." };
    }
    return { ok: false, error: "No se pudo guardar el entrenamiento." };
  }

  for (const ejercicio of ejerciciosValidados) {
    if (!ejercicio) continue;
    const { data: sesionEjercicio, error: errorEjercicio } = await supabase
      .from("sesion_ejercicios")
      .insert({
        sesion_id: sesion.id,
        ejercicio_id: ejercicio.ejercicioId,
        rutina_ejercicio_id: ejercicio.rutinaEjercicioId,
        rpe: ejercicio.rpe,
        comentario: ejercicio.comentario,
        ficha: ejercicio.ficha,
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
        bajada: s.bajada,
        peso: s.peso,
        repeticiones: s.repeticiones,
      })),
    );
    if (errorSeries) {
      await supabase.from("sesiones").delete().eq("id", sesion.id);
      return { ok: false, error: "No se pudieron guardar las series." };
    }
  }

  if (filasBloques.length > 0) {
    const { error: errorBloques } = await supabase
      .from("sesion_bloques")
      .insert(filasBloques.map((fila) => ({ ...fila, sesion_id: sesion.id })));
    if (errorBloques) {
      // Mismo criterio que arriba: deshacer el lock del día para que el alumno pueda reintentar.
      await supabase.from("sesiones").delete().eq("id", sesion.id);
      return { ok: false, error: "No se pudo guardar el resultado del AMRAP/EMOM." };
    }
  }

  // Aviso al profe en la campana del admin, recién con todo guardado y después
  // de responder: el alumno no espera a la notificación, y si falla no le
  // rompe un guardado que salió bien. Cuentan como comentario el general y los
  // de cada ejercicio o bloque AMRAP/EMOM, en el orden del plan.
  const comentarioPorId = new Map<string, string>();
  const fichaPorId = new Map<string, Ficha>();
  for (const ejercicio of ejerciciosValidados) {
    if (ejercicio?.comentario) comentarioPorId.set(ejercicio.rutinaEjercicioId, ejercicio.comentario);
    if (ejercicio?.ficha) fichaPorId.set(ejercicio.rutinaEjercicioId, ejercicio.ficha);
  }
  for (const fila of filasBloques) {
    if (fila.comentario) comentarioPorId.set(fila.rutina_bloque_id, fila.comentario);
    if (fila.ficha) fichaPorId.set(fila.rutina_bloque_id, fila.ficha);
  }
  const fichas = ordenDelPlan.flatMap(({ id, nombre }) => {
    const ficha = fichaPorId.get(id);
    return ficha ? [{ nombre, ficha }] : [];
  });
  const comentariosEjercicios = ordenDelPlan.flatMap(({ id, nombre }) => {
    const comentario = comentarioPorId.get(id);
    return comentario ? [{ nombre, comentario }] : [];
  });
  // Los comentarios ya están en la conversación del alumno: los crean los
  // triggers de sesiones/sesion_ejercicios/sesion_bloques en la base, en el
  // mismo guardado (y si fallan, la reconciliación diaria).
  after(async () => {
    await notificarEntrenamientoCompletado({
      alumnoId: user.id,
      sesionId: sesion.id,
      diaId,
      duracionSegundos,
      comentarioGeneral: comentarioSesion,
      comentariosEjercicios,
      fichas,
    });
  });

  revalidatePath("/entrenamientos");
  return { ok: true };
}

/**
 * Marca que el alumno ya vio la nota del profe, para que el modal del nav no se
 * vuelva a abrir solo. Lo que se guarda es EL TEXTO visto, no un "visto: sí":
 * cuando el profe escribe otra cosa deja de coincidir y el modal reaparece por
 * su cuenta, sin que nadie tenga que limpiar la marca al guardar el período ni
 * al abrir uno nuevo.
 *
 * El texto llega por parámetro y no se relee de la base a propósito: si el
 * profe cambió la nota entre que se renderizó la página y el alumno cerró el
 * modal, marcamos como vista la que el alumno efectivamente leyó, y la nueva le
 * va a aparecer igual.
 *
 * Va con `supabaseAdmin` porque `alumnos` sólo tiene política de SELECT para el
 * alumno; el filtro por el id de la sesión (nunca uno que venga del cliente) es
 * lo que acota la escritura a su propia fila.
 *
 * No devuelve nada: se dispara al cerrar el modal sin que nadie espere la
 * respuesta. Si falla, el alumno ya siguió con lo suyo y a lo sumo lo ve de
 * nuevo la próxima vez.
 */
export async function marcarMensajeVistoAction(mensaje: string): Promise<void> {
  if (!supabaseAdmin) return;

  const alumno = await getAlumnoActual();
  if (!alumno) return;

  await supabaseAdmin
    .from("alumnos")
    .update({ mensaje_periodo_visto: mensaje })
    .eq("id", alumno.id);
}

/**
 * Registra que el alumno ya vio (o salteó) la presentación de novedades
 * vigente, para que no se vuelva a abrir sola. Mismo criterio que
 * `marcarMensajeVistoAction`: `supabaseAdmin` porque el alumno sólo tiene
 * SELECT sobre `alumnos`, acotado a la fila de la sesión.
 *
 * La versión no viene del cliente: se guarda siempre la vigente del servidor,
 * así un cliente viejo (PWA con la versión anterior en caché) no puede marcar
 * como vista una versión que no es la que corresponde.
 *
 * Devuelve si se guardó: la presentación espera la respuesta antes de cerrar
 * (y navegar), para que la próxima pantalla ya se renderice sabiendo que la
 * vio. Si falla, igual se cierra: a lo sumo la vuelve a ver la próxima vez.
 */
export async function marcarNovedadesVistasAction(): Promise<{ ok: boolean }> {
  if (!supabaseAdmin) return { ok: false };

  const alumno = await getAlumnoActual();
  if (!alumno) return { ok: false };

  const { error } = await supabaseAdmin
    .from("alumnos")
    .update({ novedades_vistas: VERSION_NOVEDADES })
    .eq("id", alumno.id);
  if (error) {
    console.error("[novedades] no se pudo marcar como vista:", error.message);
    return { ok: false };
  }
  return { ok: true };
}
