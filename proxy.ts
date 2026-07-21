import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Chequeo optimista de sesión (lee la cookie, no toca la base) antes de
 * dejar pasar a /entrenamientos o /admin. Si Supabase no está configurado,
 * no gatea nada (modo demo).
 */
export async function proxy(request: NextRequest) {
  if (!url || !anonKey || !url.startsWith("https://")) {
    return NextResponse.next();
  }

  // El link de recuperación de contraseña entrega la sesión como
  // fragmento de URL (#access_token=...), que este chequeo (server-side,
  // basado en cookies) nunca puede ver. Esa página arma su propia sesión
  // del lado del cliente y redirige a /login sola si no hay nada válido
  // (ver app/entrenamientos/actualizar-password/RecuperarSesion.tsx).
  if (request.nextUrl.pathname === "/entrenamientos/actualizar-password") {
    return NextResponse.next();
  }

  const esRutaAdmin = request.nextUrl.pathname.startsWith("/admin");

  // El propio login de admin no puede exigir sesión de admin: si no, nadie
  // sin sesión podría llegar nunca a loguearse (loop de redirección).
  if (request.nextUrl.pathname === "/admin/login") {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const loginPath = esRutaAdmin ? "/admin/login" : "/login";

  if (!user) {
    const loginUrl = new URL(loginPath, request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Para /admin no alcanza con "hay sesión": tiene que ser específicamente
  // una cuenta de la tabla admins (un alumno logueado no cuenta).
  if (esRutaAdmin) {
    const { data: admin } = await supabase.from("admins").select("id").eq("id", user.id).maybeSingle();
    if (!admin) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return response;
}

export const config = {
  matcher: ["/entrenamientos/:path*", "/admin/:path*"],
};
