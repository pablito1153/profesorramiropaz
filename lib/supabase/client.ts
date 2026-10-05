import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Cliente de Supabase para el navegador, con la sesión de las cookies. Lo usan:
 * - el flujo de "olvidé mi contraseña": el link que manda Supabase (con el
 *   template default, sin SMTP propio no se puede personalizar) entrega la
 *   sesión como fragmento de URL (#access_token=...), que el servidor nunca
 *   ve. Hay que levantarla con JS del lado del cliente. Ver
 *   app/entrenamientos/actualizar-password/RecuperarSesion.tsx;
 * - la campana de notificaciones del admin (Realtime y marcar como leídas,
 *   con la RLS de `notificaciones`). Ver components/admin/useNotificaciones.ts.
 */
export function createClient() {
  if (!url || !anonKey || !url.startsWith("https://")) return null;
  return createBrowserClient(url, anonKey);
}
