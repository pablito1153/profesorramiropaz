import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LIMITE_HISTORIAL,
  LIMITE_SIN_LEER,
  mapearFilaNotificacion,
  type EstadoCampana,
  type FilaNotificacion,
  type Notificacion,
} from "./notificaciones";

/*
 * Consultas de notificaciones, compartidas entre el servidor (la carga inicial
 * del layout del admin y la página de Comentarios) y el navegador (ponerse al
 * día y marcar como leídas). Todas reciben un cliente con la SESIÓN del admin,
 * nunca el de servicio: la RLS de `notificaciones` deja ver y tocar solo las
 * propias (y de esas, solo `leida_at`). El filtro explícito por `admin_id` es
 * para usar los índices.
 */

const COLUMNAS = "id, tipo, alumno_id, titulo, cuerpo, datos, leida_at, created_at";

/** Las no leídas del admin (las más nuevas, hasta `LIMITE_SIN_LEER`) y cuántas son en total. */
export async function consultarNoLeidas(supabase: SupabaseClient, adminId: string): Promise<EstadoCampana> {
  const { data, count, error } = await supabase
    .from("notificaciones")
    .select(COLUMNAS, { count: "exact" })
    .eq("admin_id", adminId)
    .is("leida_at", null)
    .order("created_at", { ascending: false })
    .limit(LIMITE_SIN_LEER);
  if (error) throw new Error(`No se pudieron cargar las notificaciones: ${error.message}`);
  return { notificaciones: mapearFilas(data), noLeidas: count ?? 0 };
}

/** El historial del admin, leídas incluidas, de la más nueva a la más vieja (hasta `LIMITE_HISTORIAL`). */
export async function consultarHistorial(supabase: SupabaseClient, adminId: string): Promise<Notificacion[]> {
  const { data, error } = await supabase
    .from("notificaciones")
    .select(COLUMNAS)
    .eq("admin_id", adminId)
    .order("created_at", { ascending: false })
    .limit(LIMITE_HISTORIAL);
  if (error) throw new Error(`No se pudo cargar el historial de notificaciones: ${error.message}`);
  return mapearFilas(data);
}

function mapearFilas(filas: unknown[] | null): Notificacion[] {
  return ((filas ?? []) as FilaNotificacion[])
    .map(mapearFilaNotificacion)
    .filter((n): n is Notificacion => n !== null);
}

/** Marca como leída una notificación (con `id`) o todas las del admin (sin `id`). */
export async function marcarNotificacionesLeidas(
  supabase: SupabaseClient,
  adminId: string,
  id?: string,
): Promise<void> {
  let consulta = supabase
    .from("notificaciones")
    .update({ leida_at: new Date().toISOString() })
    .eq("admin_id", adminId)
    .is("leida_at", null);
  if (id) consulta = consulta.eq("id", id);

  const { error } = await consulta;
  if (error) throw new Error(`No se pudo marcar como leída: ${error.message}`);
}
