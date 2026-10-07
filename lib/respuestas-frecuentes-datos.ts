import type { SupabaseClient } from "@supabase/supabase-js";
import { ordenarRespuestas, type RespuestaFrecuente } from "./respuestas-frecuentes";

/*
 * Consultas de `respuestas_frecuentes`, compartidas entre el servidor (la
 * pantalla /admin/respuestas) y el navegador (el selector de los cuadros de
 * respuesta y la edición). Siempre con un cliente con la SESIÓN del admin: la
 * RLS deja ver y tocar solo las propias. El filtro por `admin_id` es explícito
 * por claridad y para usar el índice.
 */

type Fila = { id: string; texto: string; orden: number; created_at: string };
const COLUMNAS = "id, texto, orden, created_at";

function mapear(fila: Fila): RespuestaFrecuente {
  return { id: fila.id, texto: fila.texto, orden: fila.orden, creadaEn: fila.created_at };
}

/** Sin `adminId` confía en la RLS, que de todas formas devuelve solo las del admin logueado. */
export async function listarRespuestas(supabase: SupabaseClient, adminId?: string): Promise<RespuestaFrecuente[]> {
  const consulta = supabase.from("respuestas_frecuentes").select(COLUMNAS);
  const { data, error } = await (adminId ? consulta.eq("admin_id", adminId) : consulta);
  if (error) throw new Error(`No se pudieron cargar las respuestas frecuentes: ${error.message}`);
  return ordenarRespuestas(((data ?? []) as Fila[]).map(mapear));
}

export async function crearRespuesta(
  supabase: SupabaseClient,
  adminId: string,
  texto: string,
  orden: number,
): Promise<RespuestaFrecuente> {
  const { data, error } = await supabase
    .from("respuestas_frecuentes")
    .insert({ admin_id: adminId, texto, orden })
    .select(COLUMNAS)
    .single();
  if (error) throw new Error(error.message);
  return mapear(data as Fila);
}

export async function editarRespuesta(
  supabase: SupabaseClient,
  adminId: string,
  id: string,
  texto: string,
): Promise<void> {
  const { error } = await supabase.from("respuestas_frecuentes").update({ texto }).eq("id", id).eq("admin_id", adminId);
  if (error) throw new Error(error.message);
}

export async function borrarRespuesta(supabase: SupabaseClient, adminId: string, id: string): Promise<void> {
  const { error } = await supabase.from("respuestas_frecuentes").delete().eq("id", id).eq("admin_id", adminId);
  if (error) throw new Error(error.message);
}

/** Guarda el `orden` de dos frases (las que se intercambiaron). */
export async function guardarOrden(
  supabase: SupabaseClient,
  adminId: string,
  cambios: { id: string; orden: number }[],
): Promise<void> {
  const resultados = await Promise.all(
    cambios.map((c) =>
      supabase.from("respuestas_frecuentes").update({ orden: c.orden }).eq("id", c.id).eq("admin_id", adminId),
    ),
  );
  const fallo = resultados.find((r) => r.error);
  if (fallo?.error) throw new Error(fallo.error.message);
}
