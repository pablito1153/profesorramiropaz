import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Lock, LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { logout } from "@/app/login/actions";
import { InstalarApp } from "@/components/inicio/InstalarApp";
import { CAJA_TARJETA, TarjetaSeccion } from "@/components/inicio/TarjetaInicio";
import { InicioAlumno } from "@/components/ritmo/InicioAlumno";
import { MarcoAlumno } from "@/components/ritmo/MarcoAlumno";
import { getAlumnoActual } from "@/lib/alumnos";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { getPlanAlumno } from "@/lib/rutinas";
import { primerNombre, resolverEstadoInicio, seccionesInicio, type EstadoInicio } from "@/lib/inicio";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Inicio",
};

/**
 * La puerta de entrada del área del alumno. Con sesión, lo que le toca hoy
 * (`InicioAlumno`); sin sesión o dado de baja, las secciones bloqueadas. La
 * decisión de qué ve cada caso vive en `lib/inicio.ts`.
 */
export default async function Inicio() {
  const estado = await leerEstado();
  const alumno = estado.tipo === "alumno" ? await getAlumnoActual() : null;

  if (alumno) {
    const plan = await getPlanAlumno(alumno);
    return (
      <MarcoAlumno alumno={alumno}>
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
          <InicioAlumno nombre={alumno.nombre} plan={plan} periodoFin={alumno.periodoFin} hoyISO={fechaISO(hoyArgentina())} />
          {/* Se oculta sola si la app ya está instalada. */}
          <InstalarApp />
        </main>
      </MarcoAlumno>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-10 px-4 py-10 sm:py-14 lg:max-w-5xl lg:gap-12">
      <Encabezado estado={estado} />

      {estado.tipo === "admin" ? (
        <TarjetaAdmin />
      ) : (
        <div className="flex flex-col gap-3">
          {estado.tipo === "baja" && <AvisoBaja />}
          {estado.tipo === "invitado" && <TarjetaIniciarSesion />}
          <div className="grid gap-3 lg:grid-cols-3">
            {seccionesInicio(estado).map((seccion, i) => (
              <TarjetaSeccion key={seccion.clave} seccion={seccion} retraso={(i + 1) * 60} />
            ))}
          </div>
        </div>
      )}

      {estado.tipo === "invitado" && <InstalarApp />}
      {estado.tipo !== "invitado" && (
        <div className="flex justify-center lg:justify-start">
          <form action={logout}>
            <button type="submit" className={BOTON_SECUNDARIO}>
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </form>
        </div>
      )}
    </main>
  );
}

async function leerEstado(): Promise<EstadoInicio> {
  const invitado: EstadoInicio = { tipo: "invitado" };
  const supabase = await createClient();
  if (!supabase) return invitado;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return invitado;

  const [{ data: alumno }, { data: admin }] = await Promise.all([
    supabase.from("alumnos").select("nombre, activo").eq("id", user.id).maybeSingle(),
    supabase.from("admins").select("nombre").eq("id", user.id).maybeSingle(),
  ]);

  return resolverEstadoInicio({ haySesion: true, alumno, admin });
}

const BOTON_SECUNDARIO =
  "flex items-center gap-1.5 rounded-full border border-surface-high px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light";

/** Centrado en mobile y a la izquierda desde `lg`, como el resto de los encabezados de la app. */
function Encabezado({ estado }: { estado: EstadoInicio }) {
  const saludo = estado.tipo === "invitado" ? "Área del alumno" : `Hola, ${primerNombre(estado.nombre)}`;
  const bajada =
    estado.tipo === "invitado"
      ? "Tu rutina, tu nutrición y tu progreso, en un solo lugar. Iniciá sesión para empezar."
      : estado.tipo === "admin"
        ? "Esta cuenta es de administración."
        : estado.tipo === "baja"
          ? "Tu cuenta está dada de baja."
          : "¿Qué hacemos hoy?";

  return (
    <header className="inicio-entrar flex flex-col items-center gap-4 text-center lg:items-start lg:text-left">
      {/* El logo real usado como máscara, como en el menú del alumno, para que tome el rojo de la marca. */}
      <span
        aria-hidden="true"
        className="h-12 w-14 bg-blue-light"
        style={{
          maskImage: "url(/logorptransparente.webp)",
          maskSize: "contain",
          maskRepeat: "no-repeat",
          maskPosition: "center",
        }}
      />
      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Profesor Ramiro Paz</p>
        <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-tight text-ink sm:text-6xl lg:text-7xl">
          {saludo}
        </h1>
      </div>
      <p className="max-w-md text-body lg:text-lg">{bajada}</p>
    </header>
  );
}

/** Sin sesión, el perfil es la puerta de entrada: ocupa todo el ancho y es lo único con color. */
function TarjetaIniciarSesion() {
  return (
    <Link
      href="/login"
      className={`${CAJA_TARJETA} gap-6 hover:-translate-y-0.5 hover:border-blue-light/45 active:translate-y-0 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-blue-light sm:flex-row sm:items-center`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(90%_140%_at_0%_0%,rgb(201_23_37_/_34%),transparent_60%),radial-gradient(60%_90%_at_100%_100%,rgb(237_100_110_/_10%),transparent_70%)]"
      />
      <span className="flex items-center gap-4">
        <span className="glow-blue flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <UserRound className="h-6 w-6" />
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">Tu cuenta</span>
          <span className="font-display text-3xl uppercase leading-none tracking-tight text-ink sm:text-4xl">
            Iniciar sesión
          </span>
          <span className="text-sm text-body">Entrá con la cuenta que te dio Rami para desbloquear todo.</span>
        </span>
      </span>
      <span className="boton-rojo flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold transition-transform group-hover:-translate-y-0.5 sm:ml-auto">
        <LogIn className="h-4 w-4" />
        Entrar
      </span>
    </Link>
  );
}

function TarjetaAdmin() {
  return (
    <Link
      href="/admin"
      className={`${CAJA_TARJETA} gap-6 hover:-translate-y-0.5 hover:border-blue-light/45 focus-visible:ring-2 focus-visible:ring-blue-light sm:flex-row sm:items-center`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(90%_140%_at_0%_0%,rgb(201_23_37_/_26%),transparent_60%)]"
      />
      <span className="flex items-center gap-4">
        <span className="glow-blue flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">Administración</span>
          <span className="font-display text-3xl uppercase leading-none tracking-tight text-ink sm:text-4xl">
            Panel de admin
          </span>
          <span className="text-sm text-body">Alumnos, rutinas, turnos, finanzas y contenido de nutrición.</span>
        </span>
      </span>
      <ArrowRight className="h-5 w-5 text-blue-light transition-transform group-hover:translate-x-0.5 sm:ml-auto" />
    </Link>
  );
}

function AvisoBaja() {
  return (
    <div className="inicio-entrar flex items-start gap-3 rounded-lg border border-blue-light/25 bg-blue/10 p-4 text-sm text-body">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-light" />
      <p>Tu acceso fue desactivado, así que las secciones quedan bloqueadas. Consultá con el profe para reactivarlo.</p>
    </div>
  );
}
