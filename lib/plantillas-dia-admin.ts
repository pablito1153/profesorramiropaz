import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { TipoMedida } from "./repeticiones";

export type EjercicioPlantillaDia = {
  id: string; // plantilla_dia_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  /** "10" (igual en todas las series) o "8-8-6-4" (una por serie) — ver lib/repeticiones.ts. */
  repeticiones: string;
  orden: number;
  porLado: boolean;
  tipoMedida: TipoMedida;
  sinPeso: boolean;
  agrupadoConAnterior: boolean;
};

export type BloquePlantillaDia = {
  id: string; // plantilla_dia_bloque id
  nombre: string;
  orden: number;
  ejercicios: EjercicioPlantillaDia[];
};

export type PlantillaDia = {
  id: string;
  nombre: string;
  bloques: BloquePlantillaDia[];
};

const SELECT_PLANTILLA_DIA =
  "id, nombre, plantilla_dia_bloques(id, nombre, orden, plantilla_dia_ejercicios(id, series, repeticiones, orden, por_lado, tipo_medida, sin_peso, agrupado_con_anterior, ejercicio_id, ejercicios(nombre)))";

type EjercicioRow = {
  id: string;
  series: number;
  repeticiones: string;
  orden: number;
  por_lado: boolean;
  tipo_medida: TipoMedida;
  sin_peso: boolean;
  agrupado_con_anterior: boolean;
  ejercicio_id: string;
  ejercicios: { nombre: string } | { nombre: string }[] | null;
};

type BloqueRow = {
  id: string;
  nombre: string;
  orden: number;
  plantilla_dia_ejercicios: EjercicioRow[] | null;
};

function mapearFilaPlantillaDia(row: { id: string; nombre: string; plantilla_dia_bloques: BloqueRow[] | null }): PlantillaDia {
  const bloques: BloquePlantillaDia[] = (row.plantilla_dia_bloques ?? [])
    .map((b) => ({
      id: b.id,
      nombre: b.nombre,
      orden: b.orden,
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
            porLado: pe.por_lado,
            tipoMedida: pe.tipo_medida,
            sinPeso: pe.sin_peso,
            agrupadoConAnterior: pe.agrupado_con_anterior,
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

/**
 * Crea una plantilla de día completo a partir de los bloques ya resueltos del
 * constructor (típicamente el borrador entero de un día que salió bien).
 * A diferencia de las plantillas de bloque, acá se preserva la agrupación en
 * bloques con su nombre y orden. Si falla algo a mitad de camino, borra la
 * plantilla recién creada para no dejarla huérfana.
 */
export async function crearPlantillaDiaDesdeBloques(
  nombre: string,
  bloques: {
    nombre: string;
    ejercicios: {
      ejercicioId: string;
      series: number;
      repeticiones: string;
      porLado: boolean;
      tipoMedida: TipoMedida;
      sinPeso: boolean;
      agrupadoConAnterior: boolean;
    }[];
  }[],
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

  const deshacer = async () => {
    await supabaseAdmin!.from("plantillas_dia").delete().eq("id", plantilla.id);
  };

  const filasBloques = bloquesConEjercicios.map((b, i) => ({
    plantilla_dia_id: plantilla.id,
    nombre: b.nombre,
    orden: i + 1,
  }));

  const { data: bloquesCreados, error: errorBloques } = await supabaseAdmin
    .from("plantilla_dia_bloques")
    .insert(filasBloques)
    .select("id, orden");
  if (errorBloques || !bloquesCreados) {
    await deshacer();
    return { error: "No se pudieron guardar los bloques de la plantilla." };
  }

  const bloqueIdPorOrden = new Map(bloquesCreados.map((b) => [b.orden, b.id]));
  const filasEjercicios = bloquesConEjercicios.flatMap((b, i) => {
    const bloqueId = bloqueIdPorOrden.get(i + 1);
    return b.ejercicios.map((e, j) => ({
      plantilla_dia_bloque_id: bloqueId,
      ejercicio_id: e.ejercicioId,
      series: e.series,
      repeticiones: e.repeticiones,
      orden: j + 1,
      por_lado: e.porLado,
      tipo_medida: e.tipoMedida,
      sin_peso: e.sinPeso,
      agrupado_con_anterior: e.agrupadoConAnterior,
    }));
  });

  const { error: errorEjercicios } = await supabaseAdmin.from("plantilla_dia_ejercicios").insert(filasEjercicios);
  if (errorEjercicios) {
    await deshacer();
    return { error: "No se pudieron guardar los ejercicios de la plantilla." };
  }

  return { id: plantilla.id };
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
