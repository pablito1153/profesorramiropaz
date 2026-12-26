import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  IdCard,
  KeyRound,
  LifeBuoy,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { BotonNovedades } from "@/components/novedades/BotonNovedades";
import { VERSION_APP } from "@/lib/version";
import { InterruptorFotosCompartidas } from "@/components/progreso/InterruptorFotosCompartidas";
import { fechaCortaConAnio, fechaISODesdeTimestamp, hoyArgentina } from "@/lib/fecha";
import { getPerfilAlumno } from "@/lib/perfil-alumno";
import { resumenPlan } from "@/lib/resumen-plan";
import { createClient } from "@/lib/supabase/server";
import { CambiarPassword } from "../CambiarPassword";
import { CuestionarioForm } from "../cuestionario/CuestionarioForm";
import { RUTA_PERFIL, normalizarPantalla } from "@/lib/mensajes-alumnos";
import { FormularioMensaje } from "./FormularioMensaje";
import { Portada } from "@/components/ritmo/Portada";
import { SobreProfe } from "@/components/ritmo/SobreProfe";
import { EditorFotoPerfil } from "@/components/FotoPerfil";
import { fotoPerfilAlumno } from "@/lib/fotos-perfil-server";
import { quitarFotoPerfilAlumnoAction, subirFotoPerfilAlumnoAction } from "@/app/foto-perfil/actions";

export const metadata: Metadata = {
  title: "Perfil",
};

/**
 * Todo lo de la cuenta del alumno en un lugar: sus datos (de sólo lectura,
 * los carga el profe), el plan del período, la nota del profe, la privacidad
 * de las fotos, la contraseña, las respuestas del cuestionario y cerrar
 * sesión. El cuestionario sigue teniendo su propia página para el primer
 * ingreso; acá se edita dentro de un desplegable y al guardar vuelve acá.
 */
export default async function PerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ guardado?: string; desde?: string }>;
}) {
  const supabase = await createClient();
  if (!supabase) redirect("/");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/entrenamientos/perfil");

  const { data: alumno } = await supabase
    .from("alumnos")
    .select(
      "nombre, email, activo, periodo_inicio, periodo_fin, cantidad_semanas, entrenamientos_por_semana, mensaje_periodo, fotos_progreso_compartidas",
    )
    .eq("id", user.id)
    .maybeSingle();
  // Una cuenta sin fila de alumno (un admin) no tiene perfil de alumno que mostrar.
  if (!alumno) redirect("/");
  if (!alumno.activo) redirect("/entrenamientos");

  const [perfil, { data: filaPerfil }, { guardado, desde }, foto] = await Promise.all([
    getPerfilAlumno(user.id),
    supabase.from("alumno_perfiles").select("updated_at").eq("alumno_id", user.id).maybeSingle(),
    searchParams,
    fotoPerfilAlumno(user.id),
  ]);

  const plan = resumenPlan(
    {
      periodoInicio: alumno.periodo_inicio,
      periodoFin: alumno.periodo_fin,
      cantidadSemanas: alumno.cantidad_semanas,
      entrenamientosPorSemana: alumno.entrenamientos_por_semana,
    },
    hoyArgentina(),
  );

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
      <Portada>
        <div className="relative flex items-center gap-4">
          {/* Tocar la foto (o "Poner foto") la cambia: es la cara que ve el profe en la conversación. */}
          <EditorFotoPerfil
            urlInicial={foto}
            nombre={alumno.nombre}
            subir={subirFotoPerfilAlumnoAction}
            quitar={quitarFotoPerfilAlumnoAction}
            className="h-20 w-20 shrink-0 text-2xl"
            claseIniciales="bg-night text-ink"
          />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-5xl uppercase leading-[0.9] lg:text-6xl">{alumno.nombre}</h1>
            <p className="mt-1 truncate text-sm">{alumno.email}</p>
          </div>
          <SobreProfe />
        </div>
      </Portada>

      {guardado === "cuestionario" && (
        <p className="flex items-center gap-3 rounded-lg border border-blue-light/25 bg-blue/10 p-4 text-sm text-ink">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-light" />
          Guardamos tus respuestas. El profe ya las tiene actualizadas.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
      <Seccion icono={IdCard} eyebrow="Datos personales" titulo="Tus datos">
        <dl className="flex flex-col">
          <Fila etiqueta="Nombre y apellido" valor={alumno.nombre} />
          <Fila etiqueta="Mail" valor={alumno.email} />
        </dl>
        <p className="text-xs text-muted">El mail es tu usuario para entrar. ¿Algún dato mal? Avisale al profe.</p>
      </Seccion>

      <Seccion icono={CalendarRange} eyebrow="Entrenamiento" titulo="Tu plan actual">
        {plan.hayPeriodo ? (
          <dl className="flex flex-col">
            {plan.filas.map((fila) => (
              <Fila key={fila.etiqueta} etiqueta={fila.etiqueta} valor={fila.valor} />
            ))}
          </dl>
        ) : (
          <p className="text-sm text-body">El profe todavía no cargó tu período. Cuando lo haga, lo vas a ver acá.</p>
        )}
      </Seccion>

      {alumno.mensaje_periodo && (
        <Seccion icono={MessageSquare} eyebrow="Para este período" titulo="Mensaje del profe">
          <p className="whitespace-pre-line text-sm text-body">{alumno.mensaje_periodo}</p>
        </Seccion>
      )}

      <Seccion icono={ShieldCheck} eyebrow="Fotos de progreso" titulo="Privacidad" celeste>
        <InterruptorFotosCompartidas compartidasInicial={alumno.fotos_progreso_compartidas === true} />
      </Seccion>

      <Seccion icono={Sparkles} eyebrow="Qué hay de nuevo" titulo="Novedades">
        <p className="text-sm text-body">
          Estás usando la versión {VERSION_APP} de la app. Volvé a ver lo nuevo de la última actualización.
        </p>
        <BotonNovedades />
      </Seccion>

      <Seccion id="ayuda" icono={LifeBuoy} eyebrow="Ayuda" titulo="Sugerencias y errores">
        <p className="text-sm text-body">
          Contanos qué mejorarías de la app o qué no te está funcionando. Le llega directo al profe.
        </p>
        <FormularioMensaje pantalla={normalizarPantalla(desde) ?? RUTA_PERFIL} />
      </Seccion>

      <Seccion icono={KeyRound} eyebrow="Acceso" titulo="Contraseña">
        <p className="text-sm text-body">Elegí una contraseña nueva para entrar a la app.</p>
        <div className="flex">
          <CambiarPassword />
        </div>
      </Seccion>

      </div>

      <details className="group inicio-entrar rounded-lg border border-surface-high bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg p-5 outline-none focus-visible:ring-2 focus-visible:ring-blue-light [&::-webkit-details-marker]:hidden">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-blue/15 text-blue-light">
            <ClipboardList className="h-5 w-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">
              Cuestionario
            </span>
            <span className="font-bold text-ink">Tus respuestas</span>
            <span className="text-xs text-muted">
              {filaPerfil?.updated_at
                ? `Última actualización: ${fechaCortaConAnio(fechaISODesdeTimestamp(filaPerfil.updated_at))}`
                : "Todavía no las completaste."}
            </span>
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-surface-high p-5">
          <CuestionarioForm perfil={perfil} desdePerfil />
        </div>
      </details>

      <form action={logout} className="flex justify-center pt-2 lg:justify-start">
        <button
          type="submit"
          className="flex items-center gap-1.5 rounded-full border border-surface-high px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
        >
          <LogOut className="h-3.5 w-3.5" />
          Cerrar sesión
        </button>
      </form>
    </main>
  );
}

/**
 * Tarjeta de un bloque del perfil: ícono en mosaico, eyebrow de color y
 * título. 
 */
function Seccion({
  id,
  icono: Icono,
  eyebrow,
  titulo,
  celeste = false,
  children,
}: {
  id?: string;
  icono: LucideIcon;
  eyebrow: string;
  titulo: string;
  /** Privacidad va en el celeste de las fotos (y de Historial). */
  celeste?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="inicio-entrar flex scroll-mt-4 flex-col gap-4 rounded-lg border border-surface-high bg-surface p-5"
    >
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
            celeste ? "bg-celeste/20 text-celeste-light" : "bg-blue/15 text-blue-light"
          }`}
        >
          <Icono className="h-5 w-5" />
        </span>
        <div className="flex flex-col">
          <span
            className={`text-[0.6875rem] font-bold uppercase tracking-[0.08em] ${
              celeste ? "text-celeste-light" : "text-blue-light"
            }`}
          >
            {eyebrow}
          </span>
          <h2 className="font-bold text-ink">{titulo}</h2>
        </div>
      </div>
      {children}
    </section>
  );
}

function Fila({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-surface-high py-2.5 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</dt>
      <dd className="break-words text-sm font-semibold text-ink sm:text-right tabular-nums">{valor}</dd>
    </div>
  );
}

