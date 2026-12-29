import "server-only";
import { supabaseAdmin } from "./supabase/admin";
import type { ClienteFinanzas, Resultado, ResultadoEscritura } from "./finanzas";
import { mismaCategoria, validarNombreCategoria, type CategoriaPropia } from "./finanzas-gastos";

/*
 * Las categorías de gasto que crea cada admin. Siempre filtradas por su
 * admin_id: el cliente es el de servicio y no pasa por RLS.
 */

const TABLA = "finanzas_categorias_gasto";
const SIN_SUPABASE = "Falta configurar Supabase.";
const REPETIDA = "23505";
const EN_USO = "23503";

/** Todas, también las archivadas: hacen falta para nombrar los gastos viejos. */
export async function listarCategoriasPropias(
  adminId: string,
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<CategoriaPropia[]>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const { data, error } = await cliente
    .from(TABLA)
    .select("id, nombre, archivada")
    .eq("admin_id", adminId)
    .order("nombre", { ascending: true });
  if (error) {
    console.error("[finanzas] listarCategoriasPropias:", error.message);
    return { ok: false, error: "No se pudieron cargar tus categorías." };
  }
  return { ok: true, data: (data ?? []) as CategoriaPropia[] };
}

/** Crea una categoría o, si había sacado una con ese nombre, la recupera. */
export async function crearCategoriaPropia(
  params: { adminId: string; nombre: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<Resultado<CategoriaPropia>> {
  if (!cliente) return { ok: false, error: SIN_SUPABASE };
  const propias = await listarCategoriasPropias(params.adminId, cliente);
  if (!propias.ok) return propias;
  const validado = validarNombreCategoria(params.nombre, propias.data);
  if (!validado.ok) return validado;

  const sacada = propias.data.find((c) => mismaCategoria(c.nombre, validado.nombre));
  const { data, error } = sacada
    ? await cliente
        .from(TABLA)
        .update({ archivada: false, nombre: validado.nombre })
        .eq("id", sacada.id)
        .eq("admin_id", params.adminId)
        .select("id, nombre, archivada")
        .single()
    : await cliente
        .from(TABLA)
        .insert({ admin_id: params.adminId, nombre: validado.nombre })
        .select("id, nombre, archivada")
        .single();
  if (error?.code === REPETIDA) return { ok: false, error: `Ya tenés "${validado.nombre}" en la lista.` };
  if (error || !data) {
    if (error) console.error("[finanzas] crearCategoriaPropia:", error.message);
    return { ok: false, error: "No se pudo crear la categoría." };
  }
  return { ok: true, data: data as CategoriaPropia };
}

/** Le cambia el nombre: todos los gastos que la usan pasan a mostrar el nuevo. */
export async function renombrarCategoriaPropia(
  params: { adminId: string; id: string; nombre: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const propias = await listarCategoriasPropias(params.adminId, cliente);
  if (!propias.ok) return { error: propias.error };
  const validado = validarNombreCategoria(params.nombre, propias.data, params.id);
  if (!validado.ok) return { error: validado.error };

  const { data, error } = await cliente
    .from(TABLA)
    .update({ nombre: validado.nombre })
    .eq("id", params.id)
    .eq("admin_id", params.adminId)
    .select("id");
  if (error?.code === REPETIDA) return { error: `Ya tenés "${validado.nombre}" en la lista.` };
  if (error) return { error: "No se pudo cambiar el nombre." };
  if (!data || data.length === 0) return { error: "No se encontró la categoría." };
  return { ok: true };
}

/**
 * La saca de la lista. Sin gastos, se borra; si algún gasto la usa, la base no
 * deja borrarla y se archiva: el gasto conserva su categoría.
 */
export async function sacarCategoriaPropia(
  params: { adminId: string; id: string },
  cliente: ClienteFinanzas | null = supabaseAdmin,
): Promise<ResultadoEscritura> {
  if (!cliente) return { error: SIN_SUPABASE };
  const borrado = await cliente.from(TABLA).delete().eq("id", params.id).eq("admin_id", params.adminId).select("id");
  const { data, error } =
    borrado.error?.code === EN_USO
      ? await cliente.from(TABLA).update({ archivada: true }).eq("id", params.id).eq("admin_id", params.adminId).select("id")
      : borrado;
  if (error) return { error: "No se pudo sacar la categoría." };
  if (!data || data.length === 0) return { error: "No se encontró la categoría." };
  return { ok: true };
}
