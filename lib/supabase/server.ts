import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Cliente de Supabase para Server Components / Server Actions / Route
 * Handlers: lee y escribe la sesión del alumno en cookies. Devuelve null
 * si Supabase no está configurado (modo demo, ver lib/supabase.ts).
 */
export async function createClient() {
  if (!url || !anonKey || !url.startsWith("https://")) return null;

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Llamado desde un Server Component (no puede escribir cookies);
          // el proxy se encarga de refrescar la sesión en ese caso.
        }
      },
    },
  });
}
