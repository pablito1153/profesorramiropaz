import "server-only";
import { headers } from "next/headers";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Rate limiting con contadores en Postgres (tabla `rate_limits` + función
 * `consumir_rate_limit`, ver SUPABASE_SETUP.md). No hace falta Redis: el
 * volumen de este sitio es chico y la base ya está ahí.
 *
 * La cuenta la lleva la función SQL en un solo INSERT ... ON CONFLICT, así
 * dos requests simultáneos no pueden leer el mismo contador y pisarse.
 */

/** IP del visitante según los headers que setea Vercel. "desconocida" si no hay ninguno. */
export async function obtenerIp(): Promise<string> {
  const h = await headers();
  // x-forwarded-for puede venir como "cliente, proxy1, proxy2": el primero es el original.
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return h.get("x-real-ip")?.trim() || "desconocida";
}

/** La función SQL no existe todavía: falta correr la migración, no es un ataque. */
function faltaLaMigracion(codigo: string | undefined): boolean {
  // PGRST202 = PostgREST no encontró la función; 42883 = undefined_function de Postgres.
  return codigo === "PGRST202" || codigo === "42883";
}

/**
 * Consume una unidad del cupo `clave` y dice si la operación puede seguir.
 *
 * Sin Supabase configurado (modo demo) deja pasar todo: no hay nada real que
 * proteger y bloquear rompería el modo demo.
 *
 * Con la base configurada, cualquier error corta en producción (fail-closed):
 * un rate limit que se cae abierto no protege cuando más se lo necesita. En
 * desarrollo se tolera que la migración falte para no bloquear el modo local.
 */
export async function permitir(clave: string, max: number, ventanaSeg: number): Promise<boolean> {
  if (!supabaseAdmin) return process.env.NODE_ENV !== "production";

  const { data, error } = await supabaseAdmin.rpc("consumir_rate_limit", {
    p_clave: clave,
    p_max: max,
    p_ventana_seg: ventanaSeg,
  });

  if (error) {
    if (faltaLaMigracion(error.code)) {
      console.error(
        "[rate-limit] Falta consumir_rate_limit en Supabase. Aplicá las migraciones; " +
          "en producción las operaciones protegidas quedan bloqueadas.",
      );
      return process.env.NODE_ENV !== "production";
    }
    return false;
  }

  return data === true;
}

/** Atajo para el caso más común: limitar por IP del visitante. */
export async function permitirPorIp(accion: string, max: number, ventanaSeg: number): Promise<boolean> {
  const ip = await obtenerIp();
  return permitir(`${accion}:ip:${ip}`, max, ventanaSeg);
}

export const UNA_HORA = 3600;
export const QUINCE_MINUTOS = 900;
export const UN_MINUTO = 60;
