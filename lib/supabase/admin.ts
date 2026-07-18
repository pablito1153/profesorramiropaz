import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

/**
 * Cliente con la clave service_role: ignora RLS y puede crear usuarios de
 * Supabase Auth. Server-only, nunca importar desde un componente
 * "use client" — usar solo en Server Actions / Route Handlers llamados
 * desde el panel de admin (ver app/admin/entrenamientos).
 */
export const supabaseAdmin: SupabaseClient | null =
  url && serviceRoleKey && url.startsWith("https://")
    ? createSupabaseClient(url, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;
