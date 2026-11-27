import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const MINUTOS_ENTRE_REGISTROS = 5;

/**
 * Anota "última conexión" del alumno para que el profe la vea en su lista,
 * entrene o no. Escribe como mucho una vez cada 5 minutos y se saltea los
 * prefetch del router (no son visitas reales). Si falla, no rompe la navegación.
 */
async function registrarConexion(request: NextRequest, alumnoId: string, ultima: string | null) {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return;
  if (request.headers.get("next-router-prefetch") || request.headers.get("purpose") === "prefetch") return;
  if (ultima && Date.now() - new Date(ultima).getTime() < MINUTOS_ENTRE_REGISTROS * 60_000) return;

  try {
    const { createClient } = await import("@supabase/supabase-js");
    const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    await admin.from("alumnos").update({ ultima_conexion: new Date().toISOString() }).eq("id", alumnoId);
  } catch {
    // Es un dato accesorio: nunca debe trabar el acceso del alumno.
  }
}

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
  if (
    request.nextUrl.pathname === "/entrenamientos/actualizar-password" ||
    request.nextUrl.pathname === "/entrenamientos/cuestionario"
  ) {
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
    return response;
  }

  // Todo alumno activo tiene que completar el cuestionario inicial antes de
  // ver cualquier otra pantalla de /entrenamientos. Se consulta junto con
  // "activo" en una sola vuelta a la base para no gatear a una cuenta que
  // ni siquiera es de un alumno (ej. un admin que entra a /entrenamientos
  // por curiosidad) ni pisar la pantalla de "cuenta dada de baja" que ya
  // maneja app/entrenamientos/page.tsx aparte.
  const { data: alumno } = await supabase
    .from("alumnos")
    .select("activo, ultima_conexion, alumno_perfiles(alumno_id)")
    .eq("id", user.id)
    .maybeSingle();

  if (alumno) await registrarConexion(request, user.id, alumno.ultima_conexion);

  // Nutrición no tiene modo demo dentro de una sesión real: una cuenta de
  // admin (o cualquier usuario Auth sin fila de alumno) no debe entrar al
  // área educativa del alumno.
  if (request.nextUrl.pathname.startsWith("/nutricion") && !alumno) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (alumno?.activo) {
    const tienePerfil = Array.isArray(alumno.alumno_perfiles)
      ? alumno.alumno_perfiles.length > 0
      : Boolean(alumno.alumno_perfiles);
    if (!tienePerfil) {
      return NextResponse.redirect(new URL("/entrenamientos/cuestionario", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ["/entrenamientos/:path*", "/nutricion/:path*", "/admin/:path*"],
};
