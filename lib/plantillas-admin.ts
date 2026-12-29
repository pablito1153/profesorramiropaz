import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { TipoMedida, UnidadTiempo } from "./repeticiones";
import { CONFIG_NORMAL, type ConfigModalidad, type Modalidad } from "./bloques-cronometrados";

export type EjercicioPlantilla = {
  id: string; // plantilla_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
  agrupadoConAnterior: boolean;
  /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
  seguidoConAnterior?: boolean;
  descansoSegundos: number | null;
  /** Drop set: reps por bajada ("8-6-10"), null si no es. Ver lib/drop-set.ts. */
  bajadas: string | null;
};

export type Plantilla = {
  id: string;
  nombre: string;
  /** Modalidad del bloque guardado (ver lib/bloques-cronometrados.ts). */
  modalidad: Modalidad;
  duracionSegundos: number | null;
  vueltas: number | null;
  ejercicios: EjercicioPlantilla[];
};

const SELECT_PLANTILLA =
  "id, nombre, modalidad, duracion_segundos, vueltas, plantilla_ejercicios(id, series, repeticiones, orden, observaciones, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior, seguido_con_anterior, descanso_segundos, bajadas, ejercicio_id, ejercicios(nombre))";

type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  por_lado: boolean;
  tipo_medida: TipoMedida;
  unidad_tiempo: UnidadTiempo;
  sin_peso: boolean;
  al_fallo: boolean;
  agrupado_con_anterior: boolean;
  seguido_con_anterior?: boolean | null;
  descanso_segundos: number | null;
  bajadas: string | null;
  ejercicio_id: string;
  ejercicios: { nombre: string } | { nombre: string }[] | null;
};

function mapearFilaPlantilla(row: {
  id: string;
  nombre: string;
  modalidad: Modalidad;
  duracion_segundos: number | null;
  vueltas: number | null;
  plantilla_ejercicios: EjercicioRow[] | null;
}): Plantilla {
  const ejercicios: EjercicioPlantilla[] = (row.plantilla_ejercicios ?? [])
    .map((pe) => {
      const ejercicio = Array.isArray(pe.ejercicios) ? pe.ejercicios[0] : pe.ejercicios;
      return {
        id: pe.id,
        ejercicioId: pe.ejercicio_id,
        nombre: ejercicio?.nombre ?? "Ejercicio",
        series: pe.series,
        repeticiones: pe.repeticiones,
        orden: pe.orden,
        observaciones: pe.observaciones,
        porLado: pe.por_lado,
        tipoMedida: pe.tipo_medida,
        unidadTiempo: pe.unidad_tiempo,
        sinPeso: pe.sin_peso,
        alFallo: pe.al_fallo,
        agrupadoConAnterior: pe.agrupado_con_anterior,
        seguidoConAnterior: pe.seguido_con_anterior ?? false,
        descansoSegundos: pe.descanso_segundos ?? null,
        bajadas: pe.bajadas ?? null,
      };
    })
    .sort((a, b) => a.orden - b.orden);

  return {
    id: row.id,
    nombre: row.nombre,
    modalidad: row.modalidad ?? "normal",
    duracionSegundos: row.duracion_segundos,
    vueltas: row.vueltas,
    ejercicios,
  };
}

export async function listarPlantillas(): Promise<Plantilla[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("plantillas")
    .select(SELECT_PLANTILLA)
    .order("nombre")
    .order("orden", { referencedTable: "plantilla_ejercicios", ascending: true });

  return (data ?? []).map((row) => mapearFilaPlantilla(row as never));
}

export async function obtenerPlantillaPorId(id: string): Promise<Plantilla | null> {
  if (!supabaseAdmin) return null;

  const { data } = await supabaseAdmin
    .from("plantillas")
    .select(SELECT_PLANTILLA)
    .eq("id", id)
    .order("orden", { referencedTable: "plantilla_ejercicios", ascending: true })
    .maybeSingle();

  return data ? mapearFilaPlantilla(data as never) : null;
}

/** Los ejercicios de un bloque tal como llegan del editor, ya validados. */
export type EjercicioPlantillaPayload = {
  ejercicioId: string;
  series: number;
  repeticiones: string;
  observaciones: string | null;
  porLado: boolean;
  tipoMedida: TipoMedida;
  unidadTiempo: UnidadTiempo;
  sinPeso: boolean;
  alFallo: boolean;
  agrupadoConAnterior: boolean;
  /** Va seguido del anterior en la misma serie, sin parar ("10 bolitas + 10 crunch"). Ver esGrupoSeguido. */
  seguidoConAnterior?: boolean;
  descansoSegundos: number | null;
  /** Drop set: reps por bajada ("8-6-10"), null si no es. Ver lib/drop-set.ts. */
  bajadas: string | null;
};

/** Inserta los ejercicios de una plantilla numerando el orden por posición. Lo comparten crear y reemplazar. */
async function insertarEjerciciosPlantilla(
  plantillaId: string,
  ejercicios: EjercicioPlantillaPayload[],
): Promise<{ error: string } | null> {
  const filas = ejercicios.map((e, i) => ({
    plantilla_id: plantillaId,
    ejercicio_id: e.ejercicioId,
    series: e.series,
    repeticiones: e.repeticiones,
    orden: i + 1,
    observaciones: e.observaciones,
    por_lado: e.porLado,
    tipo_medida: e.tipoMedida,
    unidad_tiempo: e.unidadTiempo,
    sin_peso: e.sinPeso,
    al_fallo: e.alFallo,
    agrupado_con_anterior: e.agrupadoConAnterior,
    seguido_con_anterior: e.seguidoConAnterior ?? false,
    descanso_segundos: e.descansoSegundos ?? null,
    bajadas: e.bajadas ?? null,
  }));

  const { error } = await supabaseAdmin!.from("plantilla_ejercicios").insert(filas);
  return error ? { error: "No se pudieron guardar los ejercicios de la plantilla." } : null;
}

/**
 * Crea una plantilla nueva a partir de una lista de ejercicios ya resuelta
 * (típicamente un bloque del constructor de rutinas, guardado para reusar).
 * Si falla el insert de los ejercicios, borra la plantilla recién creada
 * para no dejarla huérfana y vacía.
 */
export async function crearPlantillaDesdeEjercicios(
  nombre: string,
  ejercicios: EjercicioPlantillaPayload[],
  config: ConfigModalidad = CONFIG_NORMAL,
): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (ejercicios.length === 0) return { error: "El bloque no tiene ejercicios." };

  const { data: plantilla, error: errorPlantilla } = await supabaseAdmin
    .from("plantillas")
    .insert({ nombre, modalidad: config.modalidad, duracion_segundos: config.duracionSegundos, vueltas: config.vueltas })
    .select("id")
    .single();
  if (errorPlantilla || !plantilla) return { error: "No se pudo crear la plantilla." };

  const fallo = await insertarEjerciciosPlantilla(plantilla.id, ejercicios);
  if (fallo) {
    await supabaseAdmin.from("plantillas").delete().eq("id", plantilla.id);
    return fallo;
  }

  return { id: plantilla.id };
}

/**
 * Pisa el contenido de una plantilla existente: renombra y cambia sus
 * ejercicios por los que llegan. Borra y reinserta en vez de hacer un diff
 * porque los ejercicios de una plantilla no tienen identidad propia — nadie
 * los referencia, ni siquiera las rutinas que salieron de esta plantilla (al
 * aplicarla se copia, ver `bloquesDesdePlantilla`).
 *
 * Si la reinserción falla, la plantilla queda renombrada y vacía. No hay
 * transacción disponible desde el cliente y una plantilla no es un dato
 * crítico (no afecta ninguna rutina ya asignada), así que se avisa y listo.
 */
export async function reemplazarPlantilla(
  id: string,
  nombre: string,
  ejercicios: EjercicioPlantillaPayload[],
  config: ConfigModalidad = CONFIG_NORMAL,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (ejercicios.length === 0) return { error: "La plantilla no tiene ejercicios." };

  const { error: errorNombre } = await supabaseAdmin
    .from("plantillas")
    .update({ nombre, modalidad: config.modalidad, duracion_segundos: config.duracionSegundos, vueltas: config.vueltas })
    .eq("id", id);
  if (errorNombre) return { error: "No se pudo guardar la plantilla." };

  const { error: errorBorrado } = await supabaseAdmin.from("plantilla_ejercicios").delete().eq("plantilla_id", id);
  if (errorBorrado) return { error: "No se pudo guardar la plantilla." };

  const fallo = await insertarEjerciciosPlantilla(id, ejercicios);
  if (fallo) return { error: "La plantilla quedó vacía: no se pudieron guardar los ejercicios." };

  return { ok: true };
}

export async function renombrarPlantilla(id: string, nombre: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantillas").update({ nombre }).eq("id", id);
  if (error) return { error: "No se pudo renombrar la plantilla." };
  return { ok: true };
}

export async function eliminarPlantilla(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantillas").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar la plantilla." };
  return { ok: true };
}

// Aplicar una plantilla ya no escribe en la base: `listarPlantillas` devuelve
// los ejercicios completos, así que el constructor la vuelca en el borrador en
// memoria y viaja con el resto de los cambios en la confirmación única.
