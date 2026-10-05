import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LIMITE_CAMPANA,
  mapearFilaNotificacion,
  type EstadoCampana,
  type FilaNotificacion,
  type Notificacion,
} from "./notificaciones";

/*
 * Consultas de la campana, compartidas entre el servidor (la carga inicial del
 * layout del admin) y el navegador (ponerse al día y marcar como leídas). Las
 * dos reciben un cliente con la SESIÓN del admin, nunca el de servicio: la RLS
 * de `notificaciones` deja ver y tocar solo las propias (y de esas, solo
 * `leida_at`). El filtro explícito por `admin_id` es para usar los índices.
 */

const COLUMNAS = "id, tipo, alumno_id, titulo, cuerpo, datos, leida_at, created_at";

/** Las últimas `LIMITE_CAMPANA` notificaciones del admin y cuántas tiene sin leer en total. */
export async function consultarNotificaciones(supabase: SupabaseClient, adminId: string): Promise<EstadoCampana> {
  const [lista, conteo] = await Promise.all([
    supabase
      .from("notificaciones")
      .select(COLUMNAS)
      .eq("admin_id", adminId)
      .order("created_at", { ascending: false })
      .limit(LIMITE_CAMPANA),
    supabase
      .from("notificaciones")
      .select("id", { count: "exact", head: true })
      .eq("admin_id", adminId)
      .is("leida_at", null),
  ]);
  const error = lista.error ?? conteo.error;
  if (error) throw new Error(`No se pudieron cargar las notificaciones: ${error.message}`);

  return {
    notificaciones: ((lista.data ?? []) as FilaNotificacion[])
      .map(mapearFilaNotificacion)
      .filter((n): n is Notificacion => n !== null),
    noLeidas: conteo.count ?? 0,
  };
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
