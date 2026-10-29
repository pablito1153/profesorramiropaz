import "server-only";
import { nombreRepetido, normalizarNombreLista } from "./nombre-lista-alumnos";
import { supabaseAdmin } from "./supabase/admin";

/*
 * Listas propias de alumnos que arma cada admin ("Por terminar"…), como chips
 * extra en la lista del panel. Tablas `admin_listas_alumnos` y
 * `admin_listas_alumnos_miembros` (migración 20261029120000_crear_listas_alumnos.sql).
 * Igual que los fijados, todo recibe el admin explícito y filtra por él: las
 * listas de uno no le aparecen al otro.
 */

type Escritura = { ok: true } | { error: string };

export type ListaAlumnos = { id: string; nombre: string; alumnoIds: string[] };

/** Las listas del admin con sus alumnos, en el orden en que las creó. */
export async function listarListas(adminId: string): Promise<ListaAlumnos[]> {
  if (!supabaseAdmin) return [];
  const { data, error } = await supabaseAdmin
    .from("admin_listas_alumnos")
    .select("id, nombre, admin_listas_alumnos_miembros(alumno_id)")
    .eq("admin_id", adminId)
    .order("posicion")
    .order("created_at");
  if (error) {
    console.error(`[listas-alumnos:listar] ${error.message}`);
    return [];
  }
  return data.map((l) => ({
    id: l.id as string,
    nombre: l.nombre as string,
    alumnoIds: ((l.admin_listas_alumnos_miembros ?? []) as { alumno_id: string }[]).map((m) => m.alumno_id),
  }));
}

/** Crea la lista al final. Devuelve su id para que el panel la deje elegida. */
export async function crearLista(adminId: string, nombre: string): Promise<{ ok: true; id: string } | { error: string }> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const normalizado = normalizarNombreLista(nombre);
  if (!normalizado.ok) return { error: normalizado.error };
  const actuales = await listarListas(adminId);
  if (nombreRepetido(normalizado.valor, actuales)) return { error: "Ya tenés una lista con ese nombre." };

  const { data, error } = await supabaseAdmin
    .from("admin_listas_alumnos")
    .insert({ admin_id: adminId, nombre: normalizado.valor, posicion: actuales.length })
    .select("id")
    .single();
  if (error) {
    console.error(`[listas-alumnos:crear] ${error.message}`);
    return { error: "No se pudo crear la lista." };
  }
  return { ok: true, id: data.id as string };
}

export async function renombrarLista(adminId: string, listaId: string, nombre: string): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const normalizado = normalizarNombreLista(nombre);
  if (!normalizado.ok) return { error: normalizado.error };
  if (nombreRepetido(normalizado.valor, await listarListas(adminId), listaId)) {
    return { error: "Ya tenés una lista con ese nombre." };
  }
  const { data, error } = await supabaseAdmin
    .from("admin_listas_alumnos")
    .update({ nombre: normalizado.valor })
    .eq("admin_id", adminId)
    .eq("id", listaId)
    .select("id");
  if (error) {
    console.error(`[listas-alumnos:renombrar] ${error.message}`);
    return { error: "No se pudo renombrar la lista." };
  }
  if (data.length === 0) return { error: "La lista ya no existe." };
  return { ok: true };
}

/** Borra la lista y sus miembros (cascade). A los alumnos no les pasa nada. */
export async function borrarLista(adminId: string, listaId: string): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  const { error } = await supabaseAdmin.from("admin_listas_alumnos").delete().eq("admin_id", adminId).eq("id", listaId);
  if (error) {
    console.error(`[listas-alumnos:borrar] ${error.message}`);
    return { error: "No se pudo borrar la lista." };
  }
  return { ok: true };
}

/** Mete o saca al alumno de la lista. Meter a uno que ya está, o sacar a uno que no estaba, no falla. */
export async function cambiarMiembroLista(
  adminId: string,
  listaId: string,
  alumnoId: string,
  dentro: boolean,
): Promise<Escritura> {
  if (!supabaseAdmin) return { error: "Falta configurar Supabase." };
  // El cliente de servicio saltea RLS: hay que chequear a mano que la lista sea de este admin.
  const { data: lista, error: errorLista } = await supabaseAdmin
    .from("admin_listas_alumnos")
    .select("id")
    .eq("admin_id", adminId)
    .eq("id", listaId)
    .maybeSingle();
  if (errorLista) {
    console.error(`[listas-alumnos:miembro] ${errorLista.message}`);
    return { error: "No se pudo guardar." };
  }
  if (!lista) return { error: "La lista ya no existe." };

  const { error } = dentro
    ? await supabaseAdmin
        .from("admin_listas_alumnos_miembros")
        .upsert({ lista_id: listaId, alumno_id: alumnoId }, { onConflict: "lista_id,alumno_id", ignoreDuplicates: true })
    : await supabaseAdmin.from("admin_listas_alumnos_miembros").delete().eq("lista_id", listaId).eq("alumno_id", alumnoId);
  if (error) {
    console.error(`[listas-alumnos:miembro] ${error.message}`);
    return { error: dentro ? "No se pudo agregar a la lista." : "No se pudo sacar de la lista." };
  }
  return { ok: true };
}
