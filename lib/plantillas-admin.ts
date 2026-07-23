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

// Aplicar una plantilla ya no escribe en la base: `listarPlantillas` devuelve
// los ejercicios completos, así que el constructor la vuelca en el borrador en
// memoria y viaja con el resto de los cambios en la confirmación única.
