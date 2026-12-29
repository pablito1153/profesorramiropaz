import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { TipoMedida, UnidadTiempo } from "./repeticiones";
import type { Modalidad } from "./bloques-cronometrados";

export type EjercicioPlantillaDia = {
  id: string; // plantilla_dia_ejercicio id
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

export type BloquePlantillaDia = {
  id: string; // plantilla_dia_bloque id
  nombre: string;
  orden: number;
  /** Modalidad del bloque (ver lib/bloques-cronometrados.ts): viaja con la plantilla para que un AMRAP siga siéndolo al aplicarla. */
  modalidad: Modalidad;
  duracionSegundos: number | null;
  vueltas: number | null;
  ejercicios: EjercicioPlantillaDia[];
};

export type PlantillaDia = {
  id: string;
  nombre: string;
  bloques: BloquePlantillaDia[];
};

const SELECT_PLANTILLA_DIA =
  "id, nombre, plantilla_dia_bloques(id, nombre, orden, modalidad, duracion_segundos, vueltas, plantilla_dia_ejercicios(id, series, repeticiones, orden, observaciones, por_lado, tipo_medida, unidad_tiempo, sin_peso, al_fallo, agrupado_con_anterior, seguido_con_anterior, descanso_segundos, bajadas, ejercicio_id, ejercicios(nombre)))";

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

type BloqueRow = {
  id: string;
  nombre: string;
  orden: number;
  modalidad: Modalidad;
  duracion_segundos: number | null;
  vueltas: number | null;
  plantilla_dia_ejercicios: EjercicioRow[] | null;
};

function mapearFilaPlantillaDia(row: { id: string; nombre: string; plantilla_dia_bloques: BloqueRow[] | null }): PlantillaDia {
  const bloques: BloquePlantillaDia[] = (row.plantilla_dia_bloques ?? [])
    .map((b) => ({
      id: b.id,
      nombre: b.nombre,
      orden: b.orden,
      modalidad: b.modalidad ?? "normal",
      duracionSegundos: b.duracion_segundos,
      vueltas: b.vueltas,
      ejercicios: (b.plantilla_dia_ejercicios ?? [])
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
        .sort((a, c) => a.orden - c.orden),
    }))
    .sort((a, b) => a.orden - b.orden);

  return { id: row.id, nombre: row.nombre, bloques };
}

export async function listarPlantillasDia(): Promise<PlantillaDia[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("plantillas_dia")
    .select(SELECT_PLANTILLA_DIA)
    .order("nombre");

  return (data ?? []).map((row) => mapearFilaPlantillaDia(row as never));
}

export async function obtenerPlantillaDiaPorId(id: string): Promise<PlantillaDia | null> {
  if (!supabaseAdmin) return null;

  const { data } = await supabaseAdmin
    .from("plantillas_dia")
    .select(SELECT_PLANTILLA_DIA)
    .eq("id", id)
    .maybeSingle();

  return data ? mapearFilaPlantillaDia(data as never) : null;
}

/** Los bloques de un día tal como llegan del editor, ya validados. */
export type BloquePlantillaDiaPayload = {
  nombre: string;
  modalidad: Modalidad;
  duracionSegundos: number | null;
  vueltas: number | null;
  ejercicios: {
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
  }[];
};

/**
 * Inserta los bloques de una plantilla de día con sus ejercicios, numerando
 * el orden por posición. Lo comparten crear y reemplazar, así no se pueden
 * desincronizar cuando se agregue una columna.
 */
async function insertarBloquesPlantillaDia(
  plantillaDiaId: string,
  bloques: BloquePlantillaDiaPayload[],
): Promise<{ error: string } | null> {
  const filasBloques = bloques.map((b, i) => ({
    plantilla_dia_id: plantillaDiaId,
    nombre: b.nombre,
    orden: i + 1,
    modalidad: b.modalidad,
    duracion_segundos: b.duracionSegundos,
    vueltas: b.vueltas,
  }));

  const { data: bloquesCreados, error: errorBloques } = await supabaseAdmin!
    .from("plantilla_dia_bloques")
    .insert(filasBloques)
    .select("id, orden");
  if (errorBloques || !bloquesCreados) return { error: "No se pudieron guardar los bloques de la plantilla." };

  const bloqueIdPorOrden = new Map(bloquesCreados.map((b) => [b.orden, b.id]));
  const filasEjercicios = bloques.flatMap((b, i) => {
    const bloqueId = bloqueIdPorOrden.get(i + 1);
    return b.ejercicios.map((e, j) => ({
      plantilla_dia_bloque_id: bloqueId,
      ejercicio_id: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: j + 1,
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
  });

  const { error: errorEjercicios } = await supabaseAdmin!
    .from("plantilla_dia_ejercicios")
    .insert(filasEjercicios);
  return errorEjercicios ? { error: "No se pudieron guardar los ejercicios de la plantilla." } : null;
}

/**
 * Crea una plantilla de día completo a partir de los bloques ya resueltos del
 * constructor (típicamente el borrador entero de un día que salió bien).
 * A diferencia de las plantillas de bloque, acá se preserva la agrupación en
 * bloques con su nombre y orden. Si falla algo a mitad de camino, borra la
 * plantilla recién creada para no dejarla huérfana.
 */
export async function crearPlantillaDiaDesdeBloques(
  nombre: string,
  bloques: BloquePlantillaDiaPayload[],
): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const bloquesConEjercicios = bloques.filter((b) => b.ejercicios.length > 0);
  if (bloquesConEjercicios.length === 0) return { error: "El día no tiene ejercicios cargados." };

  const { data: plantilla, error: errorPlantilla } = await supabaseAdmin
    .from("plantillas_dia")
    .insert({ nombre })
    .select("id")
    .single();
  if (errorPlantilla || !plantilla) return { error: "No se pudo crear la plantilla." };

  const fallo = await insertarBloquesPlantillaDia(plantilla.id, bloquesConEjercicios);
  if (fallo) {
    await supabaseAdmin.from("plantillas_dia").delete().eq("id", plantilla.id);
    return fallo;
  }

  return { id: plantilla.id };
}

/**
 * Pisa el contenido de una plantilla de día existente. Borra y reinserta:
 * bloques y ejercicios de una plantilla no tienen identidad propia y nadie
 * los referencia — al aplicar la plantilla en la rutina de un alumno se copia
 * todo con id nuevo (ver `bloquesDesdePlantillaDia`), así que editar una
 * plantilla no puede tocar ninguna rutina ya asignada.
 *
 * El borrado de los bloques cascadea a sus ejercicios (FK ON DELETE CASCADE).
 * Si la reinserción falla, la plantilla queda renombrada y vacía; se avisa,
 * porque no hay transacción disponible desde el cliente.
 */
export async function reemplazarPlantillaDia(
  id: string,
  nombre: string,
  bloques: BloquePlantillaDiaPayload[],
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const bloquesConEjercicios = bloques.filter((b) => b.ejercicios.length > 0);
  if (bloquesConEjercicios.length === 0) return { error: "El día no tiene ejercicios cargados." };

  const { error: errorNombre } = await supabaseAdmin.from("plantillas_dia").update({ nombre }).eq("id", id);
  if (errorNombre) return { error: "No se pudo guardar la plantilla." };

  const { error: errorBorrado } = await supabaseAdmin
    .from("plantilla_dia_bloques")
    .delete()
    .eq("plantilla_dia_id", id);
  if (errorBorrado) return { error: "No se pudo guardar la plantilla." };

  const fallo = await insertarBloquesPlantillaDia(id, bloquesConEjercicios);
  if (fallo) return { error: "La plantilla quedó vacía: no se pudieron guardar los bloques." };

  return { ok: true };
}

export async function renombrarPlantillaDia(id: string, nombre: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantillas_dia").update({ nombre }).eq("id", id);
  if (error) return { error: "No se pudo renombrar la plantilla." };
  return { ok: true };
}

export async function eliminarPlantillaDia(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantillas_dia").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar la plantilla." };
  return { ok: true };
}
