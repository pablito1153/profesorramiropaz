import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { TipoMedida } from "./repeticiones";

export type EjercicioPlantilla = {
  id: string; // plantilla_ejercicio id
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

export type Plantilla = {
  id: string;
  nombre: string;
  ejercicios: EjercicioPlantilla[];
};

const SELECT_PLANTILLA =
  "id, nombre, plantilla_ejercicios(id, series, repeticiones, orden, por_lado, tipo_medida, sin_peso, agrupado_con_anterior, ejercicio_id, ejercicios(nombre))";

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

function mapearFilaPlantilla(row: { id: string; nombre: string; plantilla_ejercicios: EjercicioRow[] | null }): Plantilla {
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
        porLado: pe.por_lado,
        tipoMedida: pe.tipo_medida,
        sinPeso: pe.sin_peso,
        agrupadoConAnterior: pe.agrupado_con_anterior,
      };
    })
    .sort((a, b) => a.orden - b.orden);

  return { id: row.id, nombre: row.nombre, ejercicios };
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

export async function crearPlantilla(nombre: string): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin.from("plantillas").insert({ nombre }).select("id").single();
  if (error) return { error: "No se pudo crear la plantilla." };
  return { id: data.id };
}

/**
 * Crea una plantilla nueva a partir de una lista de ejercicios ya resuelta
 * (típicamente un bloque del constructor de rutinas, guardado para reusar).
 * Si falla el insert de los ejercicios, borra la plantilla recién creada
 * para no dejarla huérfana y vacía.
 */
export async function crearPlantillaDesdeEjercicios(
  nombre: string,
  ejercicios: {
    ejercicioId: string;
    series: number;
    repeticiones: string;
    porLado: boolean;
    tipoMedida: TipoMedida;
    sinPeso: boolean;
    agrupadoConAnterior: boolean;
  }[],
): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  if (ejercicios.length === 0) return { error: "El bloque no tiene ejercicios." };

  const { data: plantilla, error: errorPlantilla } = await supabaseAdmin
    .from("plantillas")
    .insert({ nombre })
    .select("id")
    .single();
  if (errorPlantilla || !plantilla) return { error: "No se pudo crear la plantilla." };

  const filas = ejercicios.map((e, i) => ({
    plantilla_id: plantilla.id,
    ejercicio_id: e.ejercicioId,
    series: e.series,
    repeticiones: e.repeticiones,
    orden: i + 1,
    por_lado: e.porLado,
    tipo_medida: e.tipoMedida,
    sin_peso: e.sinPeso,
    agrupado_con_anterior: e.agrupadoConAnterior,
  }));

  const { error: errorEjercicios } = await supabaseAdmin.from("plantilla_ejercicios").insert(filas);
  if (errorEjercicios) {
    await supabaseAdmin.from("plantillas").delete().eq("id", plantilla.id);
    return { error: "No se pudieron guardar los ejercicios de la plantilla." };
  }

  return { id: plantilla.id };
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

export async function agregarEjercicioPlantilla(
  plantillaId: string,
  ejercicioId: string,
  series: number,
  repeticiones: string,
  porLado: boolean,
  tipoMedida: TipoMedida,
  sinPeso: boolean,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: existentes } = await supabaseAdmin
    .from("plantilla_ejercicios")
    .select("orden")
    .eq("plantilla_id", plantillaId)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrden = (existentes?.[0]?.orden ?? 0) + 1;

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").insert({
    plantilla_id: plantillaId,
    ejercicio_id: ejercicioId,
    series,
    repeticiones,
    orden: siguienteOrden,
    por_lado: porLado,
    tipo_medida: tipoMedida,
    sin_peso: sinPeso,
  });
  if (error) return { error: "No se pudo agregar el ejercicio." };
  return { ok: true };
}

export async function editarEjercicioPlantilla(
  id: string,
  series: number,
  repeticiones: string,
  porLado: boolean,
  tipoMedida: TipoMedida,
  sinPeso: boolean,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin
    .from("plantilla_ejercicios")
    .update({ series, repeticiones, por_lado: porLado, tipo_medida: tipoMedida, sin_peso: sinPeso })
    .eq("id", id);
  if (error) return { error: "No se pudo actualizar." };
  return { ok: true };
}

export async function eliminarEjercicioPlantilla(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar." };
  return { ok: true };
}

// Aplicar una plantilla ya no escribe en la base: `listarPlantillas` devuelve
// los ejercicios completos, así que el constructor la vuelca en el borrador en
// memoria y viaja con el resto de los cambios en la confirmación única.
