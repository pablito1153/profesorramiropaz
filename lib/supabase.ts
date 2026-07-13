import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Cliente de Supabase. Si faltan las variables de entorno la app
 * funciona en "modo demo" con datos en memoria (ver lib/turnos.ts),
 * así el esqueleto se puede ver sin configurar nada.
 */
export const supabase: SupabaseClient | null =
  url && anonKey && url.startsWith("https://") ? createClient(url, anonKey) : null;

export const isDemo = supabase === null;
