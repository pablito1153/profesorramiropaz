import "server-only";
import { supabaseAdmin } from "./supabase/admin";

/**
 * La clave temporal con la que se dio de alta un alumno, guardada para poder
 * reenviarle el acceso. La tabla sólo la ve la service role, y un trigger en
 * auth.users borra la fila apenas el alumno cambia la clave (migración
 * 20261112120000_accesos_temporales.sql): si no hay fila, ya no hay acceso
 * que reenviar.
 */
export async function guardarAccesoTemporal(alumnoId: string, password: string): Promise<void> {
  if (!supabaseAdmin) return;
  const { error } = await supabaseAdmin
    .from("accesos_temporales")
    .upsert({ alumno_id: alumnoId, password, creado_en: new Date().toISOString() });
  if (error) console.error("No se pudo guardar la clave temporal del alumno", error.message);
}

/** La clave temporal vigente, o null si el alumno ya eligió la suya (o la cuenta es anterior a 2.46). */
export async function obtenerAccesoTemporal(
  alumnoId: string,
): Promise<{ ok: true; password: string | null } | { ok: false; error: string }> {
  if (!supabaseAdmin) return { ok: false, error: "Falta configurar Supabase." };
  const { data, error } = await supabaseAdmin
    .from("accesos_temporales")
    .select("password")
    .eq("alumno_id", alumnoId)
    .maybeSingle();
  if (error) return { ok: false, error: "No se pudo leer el acceso del alumno." };
  return { ok: true, password: data?.password ?? null };
}
