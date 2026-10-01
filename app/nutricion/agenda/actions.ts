"use server";

import { createClient } from "@/lib/supabase/server";
import { rangoMes } from "@/lib/fecha";
import { esComidaLibre, validarTextoLibre } from "@/lib/comida-libre";
import {
  listarAgendaRango,
  mapearFilaComidaAgenda,
  SELECT_COMIDA_AGENDA,
  type ComidaAgenda,
} from "@/lib/nutricion-agenda";

export type AgendaMesState =
  | { ok: true; comidas: ComidaAgenda[] }
  | { ok: false; error: string };

/**
 * Trae toda la agenda de un mes calendario en una sola consulta (ver
 * `listarAgendaRango`). La usa el cliente al montar la pantalla y al navegar
 * a un mes que todavía no tiene en memoria — seleccionar un día no dispara
 * ninguna consulta nueva, se resuelve con lo que ya está acá.
 */
export async function obtenerAgendaMesAction(anio: number, mes: number): Promise<AgendaMesState> {
  if (!Number.isInteger(anio) || !Number.isInteger(mes) || mes < 1 || mes > 12) {
    return { ok: false, error: "Mes inválido." };
  }
  try {
    const { desde, hasta } = rangoMes(anio, mes);
    return { ok: true, comidas: await listarAgendaRango(desde, hasta) };
  } catch {
    return { ok: false, error: "No pudimos cargar tus comidas. Probá de nuevo." };
  }
}

export type GuardarComidaState =
  | { ok: true; comida: ComidaAgenda }
  | { ok: false; error: string };

/**
 * Carga una receta en la agenda del alumno logueado. Si `reemplazarId` viene
 * cargado, primero borra esa fila (permite "cambiar" una comida ya elegida
 * sin dejar dos recetas donde antes había una, ni necesitar una policy de
 * UPDATE: cada receta planificada sigue siendo un registro independiente,
 * insertado o borrado, nunca modificado).
 *
 * `alumno_id` sale de la sesión (`auth.getUser()`), nunca del cliente. La
 * policy de INSERT valida además que la receta esté publicada y que la
 * categoría sea una de las suyas reales — acá sólo se traduce el error.
 */
export async function guardarComidaAgendaAction(
  fecha: string,
  categoriaId: string,
  recetaId: string,
  reemplazarId?: string,
): Promise<GuardarComidaState> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: "Fecha inválida." };
  if (!categoriaId || !recetaId) return { ok: false, error: "Faltan datos de la comida." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  if (reemplazarId) {
    // Best-effort: si el borrado falla igual seguimos e insertamos la nueva;
    // en el peor caso la comida vieja queda repetida y el alumno la borra a
    // mano, mejor que perder la elección nueva por un fallo intermedio.
    await supabase.from("nutricion_agenda").delete().eq("id", reemplazarId);
  }

  const { data, error } = await supabase
    .from("nutricion_agenda")
    .insert({ alumno_id: user.id, fecha, categoria_id: categoriaId, receta_id: recetaId })
    .select(SELECT_COMIDA_AGENDA)
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return { ok: false, error: "Esa receta ya está cargada en esta comida." };
    }
    return { ok: false, error: "No se pudo guardar la comida." };
  }

  return { ok: true, comida: await mapearFilaComidaAgenda(supabase, data) };
}

/**
 * Carga en la agenda algo que el alumno comió y que no es una receta de la
 * app. Igual que `guardarComidaAgendaAction`, "editar" es borrar la fila vieja
 * e insertar la nueva (no hay policy de UPDATE), y `alumno_id` sale de la
 * sesión. El texto se vuelve a validar acá: lo que valida el cliente es sólo
 * comodidad. Los `check` de la tabla son la última barrera.
 */
export async function guardarComidaLibreAgendaAction(
  fecha: string,
  categoriaId: string,
  texto: string,
  reemplazarId?: string,
): Promise<GuardarComidaState> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { ok: false, error: "Fecha inválida." };
  if (!categoriaId) return { ok: false, error: "Faltan datos de la comida." };
  const validado = validarTextoLibre(texto);
  if (!validado.ok) return validado;

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  if (reemplazarId) {
    // Mismo criterio que con las recetas: si el borrado falla seguimos e
    // insertamos igual, antes que perder lo que el alumno acaba de escribir.
    await supabase.from("nutricion_agenda").delete().eq("id", reemplazarId);
  }

  const { data, error } = await supabase
    .from("nutricion_agenda")
    .insert({ alumno_id: user.id, fecha, categoria_id: categoriaId, texto_libre: validado.texto })
    .select(SELECT_COMIDA_AGENDA)
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return { ok: false, error: "Eso ya está cargado en esta comida." };
    }
    return { ok: false, error: "No se pudo guardar la comida." };
  }

  return { ok: true, comida: await mapearFilaComidaAgenda(supabase, data) };
}

export type EliminarComidaState = { ok: true } | { ok: false; error: string };

/** Borra una comida planificada. RLS ya garantiza que sólo se puede borrar la propia (ver migración). */
export async function eliminarComidaAgendaAction(id: string): Promise<EliminarComidaState> {
  if (!id) return { ok: false, error: "Falta la comida a eliminar." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const { error } = await supabase.from("nutricion_agenda").delete().eq("id", id);
  if (error) return { ok: false, error: "No se pudo eliminar la comida." };
  return { ok: true };
}

export type CopiarDiaState =
  | { ok: true; copiadas: number; comidas: ComidaAgenda[] }
  | { ok: false; error: string };

/**
 * Copia las comidas de `fechaOrigen` a `fechaDestino`. Nunca borra ni
 * pisa nada: usa upsert con `ignoreDuplicates` sobre el unique de la tabla
 * (alumno+fecha+categoria+receta), así que una combinación que el destino ya
 * tenía simplemente no se vuelve a insertar, sin error y sin duplicarla.
 * Las comidas cuya receta ya no está disponible (borrada o despublicada) no
 * se copian: no hay nada válido que insertar para ellas. Las comidas que el
 * alumno escribió a mano sí se copian, salvo las que el destino ya tiene.
 */
export async function copiarDiaAgendaAction(
  fechaOrigen: string,
  fechaDestino: string,
): Promise<CopiarDiaState> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaOrigen) || !/^\d{4}-\d{2}-\d{2}$/.test(fechaDestino)) {
    return { ok: false, error: "Fecha inválida." };
  }
  if (fechaOrigen === fechaDestino) return { ok: false, error: "Elegí un día distinto al de origen." };

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  let origen: ComidaAgenda[];
  try {
    origen = await listarAgendaRango(fechaOrigen, fechaOrigen);
  } catch {
    return { ok: false, error: "No se pudo leer el día de origen." };
  }

  const filas = origen
    .filter((comida) => comida.receta !== null)
    .map((comida) => ({
      alumno_id: user.id,
      fecha: fechaDestino,
      categoria_id: comida.categoriaId,
      receta_id: comida.receta!.id,
    }));
  const libresOrigen = origen.filter((comida) => esComidaLibre(comida));

  if (filas.length === 0 && libresOrigen.length === 0) {
    return { ok: false, error: "Ese día no tiene comidas para copiar." };
  }

  let copiadas = 0;

  if (filas.length > 0) {
    const { data, error } = await supabase
      .from("nutricion_agenda")
      .upsert(filas, { onConflict: "alumno_id,fecha,categoria_id,receta_id", ignoreDuplicates: true })
      .select("id");
    if (error) return { ok: false, error: "No se pudo copiar el día." };
    copiadas += data?.length ?? 0;
  }

  if (libresOrigen.length > 0) {
    // El índice único de las comidas libres es parcial y un upsert no puede
    // apuntarle, así que lo que el destino ya tiene se filtra acá antes de insertar.
    let destinoActual: ComidaAgenda[];
    try {
      destinoActual = await listarAgendaRango(fechaDestino, fechaDestino);
    } catch {
      return { ok: false, error: "No se pudo leer el día de destino." };
    }
    const yaCargadas = new Set(
      destinoActual.filter((comida) => esComidaLibre(comida)).map((comida) => `${comida.categoriaId}|${comida.textoLibre}`),
    );
    const nuevas = libresOrigen
      .filter((comida) => !yaCargadas.has(`${comida.categoriaId}|${comida.textoLibre}`))
      .map((comida) => ({
        alumno_id: user.id,
        fecha: fechaDestino,
        categoria_id: comida.categoriaId,
        texto_libre: comida.textoLibre,
      }));
    if (nuevas.length > 0) {
      const { error } = await supabase.from("nutricion_agenda").insert(nuevas);
      if (error) return { ok: false, error: "No se pudo copiar el día." };
      copiadas += nuevas.length;
    }
  }

  let comidas: ComidaAgenda[];
  try {
    comidas = await listarAgendaRango(fechaDestino, fechaDestino);
  } catch {
    return { ok: false, error: "Se copió, pero no pudimos releer el día destino. Volvé a abrirlo." };
  }

  return { ok: true, copiadas, comidas };
}
