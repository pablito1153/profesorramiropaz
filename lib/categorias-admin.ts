import "server-only";
import { supabaseAdmin } from "./supabase/admin";

export type Categoria = {
  id: string;
  nombre: string;
  /** Cuántos ejercicios la tienen asignada. Sirve para avisar cuántos quedarían huérfanos al borrarla. */
  cantidadEjercicios: number;
};

/**
 * Las categorías son entidades propias desde la migración `categorias_tabla_y_fk`.
 * Antes salían de un `distinct` sobre `ejercicios.categoria`, así que no podía
 * existir una categoría vacía ni renombrarse en un solo lugar.
 */
export async function listarCategorias(): Promise<Categoria[]> {
  if (!supabaseAdmin) return [];

  const { data } = await supabaseAdmin
    .from("categorias")
    .select("id, nombre, ejercicios(count)")
    .order("nombre");

  return (data ?? []).map((row) => {
    const r = row as { id: string; nombre: string; ejercicios: { count: number }[] | null };
    return {
      id: r.id,
      nombre: r.nombre,
      cantidadEjercicios: r.ejercicios?.[0]?.count ?? 0,
    };
  });
}

export async function crearCategoria(nombre: string): Promise<{ id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { data, error } = await supabaseAdmin.from("categorias").insert({ nombre }).select("id").single();
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe una categoría con ese nombre." : "No se pudo crear la categoría.",
    };
  }
  return { id: data.id };
}

/**
 * Renombrar toca un solo lugar: los ejercicios apuntan por id. (Un trigger
 * arrastra además la columna de texto vieja mientras siga existiendo — ver
 * `propagar_nombre_categoria`.)
 */
export async function renombrarCategoria(id: string, nombre: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("categorias").update({ nombre }).eq("id", id);
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe una categoría con ese nombre." : "No se pudo renombrar la categoría.",
    };
  }
  return { ok: true };
}

/**
 * Borra la categoría y deja huérfanos a sus ejercicios: ninguno se pierde. Eso
 * lo hace el `ON DELETE SET NULL` de la FK, no este código — por eso no puede
 * quedar a medias ni dejar ejercicios apuntando a una categoría que ya no está.
 */
export async function eliminarCategoria(id: string): Promise<{ ok: true } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };

  const { error } = await supabaseAdmin.from("categorias").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar la categoría." };
  return { ok: true };
}
