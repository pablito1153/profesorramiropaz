import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Lock, LogIn, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { logout } from "@/app/login/actions";
import { AvisosDelProfe } from "@/components/inicio/AvisosDelProfe";
import { InstalarApp } from "@/components/inicio/InstalarApp";import { CAJA_SECCION, CAJA_TARJETA, TarjetaSeccion } from "@/components/inicio/TarjetaInicio";
import { consultarConversacion } from "@/lib/conversaciones-datos";
import type { Conversacion } from "@/lib/conversaciones";
import { primerNombre, resolverEstadoInicio, seccionesInicio, type EstadoInicio } from "@/lib/inicio";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Inicio",
};

/**
 * La puerta de entrada del área del alumno: Entrenamiento, Nutrición,
 * Historial y el perfil, cada uno con su color. Sin sesión, las secciones se
 * ven bloqueadas y el perfil pasa a ser "Iniciar sesión". La decisión de qué
 * ve cada caso vive en `lib/inicio.ts`.
 */
export default async function Inicio() {
  const { estado, alumnoId, conversacion } = await leerEstado();

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-10 px-4 py-10 sm:py-14 lg:max-w-5xl lg:gap-12">
      <Encabezado estado={estado} />

      {estado.tipo === "admin" ? (
        <TarjetaAdmin />
      ) : (
        <div className="flex flex-col gap-3">
          {estado.tipo === "baja" && <AvisoBaja />}
          {estado.tipo === "invitado" && <TarjetaIniciarSesion />}
          {estado.tipo === "alumno" && alumnoId && <AvisosDelProfe alumnoId={alumnoId} conversacionInicial={conversacion} />}
          {/* Con sesión va antes de las secciones, para que sea lo primero que se vea; se oculta sola si ya está instalada. */}
          {estado.tipo === "alumno" && <InstalarApp />}
          <div className={`grid gap-3 ${estado.tipo === "alumno" ? "sm:grid-cols-2" : "lg:grid-cols-3"}`}>
            {seccionesInicio(estado).map((seccion, i) => (
              <TarjetaSeccion key={seccion.clave} seccion={seccion} retraso={(i + 1) * 60} />
            ))}
            {estado.tipo === "alumno" && <TarjetaPerfil nombre={estado.nombre} />}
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

type LecturaInicio = { estado: EstadoInicio; alumnoId: string | null; conversacion: Conversacion | null };

async function leerEstado(): Promise<LecturaInicio> {
  const invitado: LecturaInicio = { estado: { tipo: "invitado" }, alumnoId: null, conversacion: null };
  const supabase = await createClient();
  if (!supabase) return invitado;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return invitado;

  const [{ data: alumno }, { data: admin }] = await Promise.all([
    supabase.from("alumnos").select("nombre, activo, solo_antropometria").eq("id", user.id).maybeSingle(),
    supabase.from("admins").select("nombre").eq("id", user.id).maybeSingle(),
  ]);

  const estado = resolverEstadoInicio({
    haySesion: true,
    alumno: alumno && { nombre: alumno.nombre, activo: alumno.activo, soloAntropometria: alumno.solo_antropometria },
    admin,
  });
  if (estado.tipo !== "alumno") return { estado, alumnoId: null, conversacion: null };

  // Si no se puede consultar, simplemente no hay tarjeta: el Inicio no se cae por eso.
  const conversacion = await consultarConversacion(supabase, user.id).catch(() => null);
  return { estado, alumnoId: user.id, conversacion };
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

/** Con sesión, el perfil cierra la grilla: iniciales, nombre y el acceso a la página de perfil. */
function TarjetaPerfil({ nombre }: { nombre: string }) {
  const iniciales = nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join("");

  return (
    <Link
      href="/entrenamientos/perfil"
      style={{ animationDelay: "240ms" }}
      className={`${CAJA_SECCION} hover:-translate-y-0.5 hover:border-ink/20 active:translate-y-0 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-ink/60`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(120%_85%_at_0%_0%,rgb(255_255_255_/_6%),transparent_62%)]"
      />
      {/* Marca de agua como las de las secciones: un busto (cabeza y hombros), en el neutro de esta tarjeta. */}
      <UserRound
        aria-hidden="true"
        className="absolute -bottom-8 -right-8 -z-10 h-40 w-40 -rotate-12 text-ink opacity-[0.06] transition-transform duration-500 ease-[var(--ease-out-app)] group-hover:-rotate-6 group-hover:scale-105"
      />
      <span className="flex items-start justify-between gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink/10 text-sm font-extrabold text-ink ring-1 ring-ink/15">
          {iniciales}
        </span>
        <ArrowRight className="h-5 w-5 text-body transition-transform group-hover:translate-x-0.5" />
      </span>
      <span className="flex flex-col gap-1.5">
        <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted">Tu cuenta</span>
        <span className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Perfil</span>
        <span className="truncate text-sm text-body">{nombre} · Datos, plan y cuenta</span>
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
