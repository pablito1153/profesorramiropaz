import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export type EjercicioPlantilla = {
  id: string; // plantilla_ejercicio id
  ejercicioId: string;
  nombre: string;
  series: number;
  repeticiones: number;
  orden: number;
};

export type Plantilla = {
  id: string;
  nombre: string;
  ejercicios: EjercicioPlantilla[];
};

export async function listarPlantillas(): Promise<Plantilla[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("plantillas")
    .select("id, nombre, plantilla_ejercicios(id, series, repeticiones, orden, ejercicio_id, ejercicios(nombre))")
    .order("nombre")
    .order("orden", { referencedTable: "plantilla_ejercicios", ascending: true });

  type EjercicioRow = {
    id: string;
    series: number;
    repeticiones: number;
    orden: number;
    ejercicio_id: string;
    ejercicios: { nombre: string } | { nombre: string }[] | null;
  };

  return (data ?? []).map((row) => {
    const r = row as { id: string; nombre: string; plantilla_ejercicios: EjercicioRow[] | null };
    const ejercicios: EjercicioPlantilla[] = (r.plantilla_ejercicios ?? [])
      .map((pe) => {
        const ejercicio = Array.isArray(pe.ejercicios) ? pe.ejercicios[0] : pe.ejercicios;
        return {
          id: pe.id,
          ejercicioId: pe.ejercicio_id,
          nombre: ejercicio?.nombre ?? "Ejercicio",
          series: pe.series,
          repeticiones: pe.repeticiones,
          orden: pe.orden,
        };
      })
      .sort((a, b) => a.orden - b.orden);

    return { id: r.id, nombre: r.nombre, ejercicios };
  });
}

export async function crearPlantilla(nombre: string): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin.from("plantillas").insert({ nombre }).select("id").single();
  if (error) return { error: "No se pudo crear la plantilla." };
  return { id: data.id };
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
  repeticiones: number,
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
  });
  if (error) return { error: "No se pudo agregar el ejercicio." };
  return { ok: true };
}

export async function editarEjercicioPlantilla(
  id: string,
  series: number,
  repeticiones: number,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").update({ series, repeticiones }).eq("id", id);
  if (error) return { error: "No se pudo actualizar." };
  return { ok: true };
}

export async function eliminarEjercicioPlantilla(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("plantilla_ejercicios").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar." };
  return { ok: true };
}

/**
 * Aplica una plantilla a un alumno+fecha: crea un bloque nuevo con el nombre
 * de la plantilla y copia sus ejercicios como rutina_ejercicios normales.
 * A partir de acá quedan como filas sueltas (editables/eliminables una por
 * una, igual que si se hubieran cargado a mano), no queda ningún vínculo
 * con la plantilla de origen.
 */
export async function aplicarPlantilla(
  plantillaId: string,
  alumnoId: string,
  fecha: string,
): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data: plantilla } = await supabaseAdmin
    .from("plantillas")
    .select("nombre, plantilla_ejercicios(ejercicio_id, series, repeticiones, orden)")
    .eq("id", plantillaId)
    .single();
  if (!plantilla) return { error: "No se encontró la plantilla." };

  const { data: bloquesExistentes } = await supabaseAdmin
    .from("rutina_bloques")
    .select("orden")
    .eq("alumno_id", alumnoId)
    .eq("fecha", fecha)
    .order("orden", { ascending: false })
    .limit(1);

  const siguienteOrdenBloque = (bloquesExistentes?.[0]?.orden ?? 0) + 1;

  const { data: bloque, error: errorBloque } = await supabaseAdmin
    .from("rutina_bloques")
    .insert({ alumno_id: alumnoId, fecha, nombre: plantilla.nombre, orden: siguienteOrdenBloque })
    .select("id")
    .single();
  if (errorBloque || !bloque) return { error: "No se pudo crear el bloque." };

  const ejercicios = (plantilla.plantilla_ejercicios ?? []) as {
    ejercicio_id: string;
    series: number;
    repeticiones: number;
    orden: number;
  }[];

  if (ejercicios.length === 0) return { ok: true };

  const filas = ejercicios
    .sort((a, b) => a.orden - b.orden)
    .map((ej, i) => ({
      alumno_id: alumnoId,
      fecha,
      bloque_id: bloque.id,
      ejercicio_id: ej.ejercicio_id,
      series: ej.series,
      repeticiones: ej.repeticiones,
      orden: i + 1,
    }));

  const { error: errorEjercicios } = await supabaseAdmin.from("rutina_ejercicios").insert(filas);
  if (errorEjercicios) return { error: "El bloque se creó, pero no se pudieron copiar los ejercicios." };

  return { ok: true };
}
