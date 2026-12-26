import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckCircle2, ChevronDown, LogOut } from "lucide-react";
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
import { DatosPerfil, PortadaPerfil, SeccionPerfil } from "@/components/ritmo/Perfil";
import { TarjetaRami } from "@/components/ritmo/Sesion";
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
      {/* Tocar la foto (o "Poner foto") la cambia: es la cara que ve el profe en la conversación. */}
      <PortadaPerfil
        nombre={alumno.nombre}
        email={alumno.email}
        foto={
          <EditorFotoPerfil
            urlInicial={foto}
            nombre={alumno.nombre}
            subir={subirFotoPerfilAlumnoAction}
            quitar={quitarFotoPerfilAlumnoAction}
            diagonal
          />
        }
      />

      {guardado === "cuestionario" && (
        <p className="flex items-center gap-3 rounded-lg border border-blue-light/25 bg-blue/10 p-4 text-sm text-ink">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-light" />
          Guardamos tus respuestas. El profe ya las tiene actualizadas.
        </p>
      )}

      {/* Lo del entrenamiento a la izquierda; la cuenta, al costado en compu. */}
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
        <div className="flex min-w-0 flex-col gap-8">
          <SeccionPerfil titulo="Tu plan" destacada>
            <DatosPerfil
              datos={[
                { etiqueta: "Nombre", valor: alumno.nombre },
                { etiqueta: "Mail", valor: alumno.email },
                ...(plan.hayPeriodo ? plan.filas : []),
              ]}
            />
            <p className="text-sm text-muted">
              {plan.hayPeriodo
                ? "El mail es tu usuario para entrar. ¿Algún dato mal? Avisale al profe."
                : "El profe todavía no cargó tu período. Cuando lo haga, lo vas a ver acá."}
            </p>
          </SeccionPerfil>

          {alumno.mensaje_periodo && <TarjetaRami titulo="Para este período">{alumno.mensaje_periodo}</TarjetaRami>}

          <SeccionPerfil titulo="Privacidad">
            <InterruptorFotosCompartidas compartidasInicial={alumno.fotos_progreso_compartidas === true} />
          </SeccionPerfil>
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <SeccionPerfil id="ayuda" titulo="Sugerencias y errores">
            <p className="text-base text-body">
              Contanos qué mejorarías de la app o qué no te está funcionando. Le llega directo al profe.
            </p>
            <FormularioMensaje pantalla={normalizarPantalla(desde) ?? RUTA_PERFIL} />
          </SeccionPerfil>

          <SeccionPerfil titulo="Novedades">
            <p className="text-base text-body">
              Estás usando la versión {VERSION_APP} de la app. Volvé a ver lo nuevo de la última actualización.
            </p>
            <BotonNovedades />
          </SeccionPerfil>

          <SeccionPerfil titulo="Contraseña">
            <p className="text-base text-body">Elegí una contraseña nueva para entrar a la app.</p>
            <div className="flex">
              <CambiarPassword />
            </div>
          </SeccionPerfil>
        </div>
      </div>

      <details className="group border-y border-surface-high">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-5 outline-none focus-visible:ring-2 focus-visible:ring-blue-light [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="font-display text-3xl uppercase leading-none text-ink">Tu cuestionario</span>
            <span className="text-sm text-muted">
              {filaPerfil?.updated_at
                ? `Última actualización: ${fechaCortaConAnio(fechaISODesdeTimestamp(filaPerfil.updated_at))}`
                : "Todavía no lo completaste."}
            </span>
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="pb-6 pt-1">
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
