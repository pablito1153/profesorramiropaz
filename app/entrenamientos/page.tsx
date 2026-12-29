import { Lock, LogOut } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { getPlanAlumno, getUltimosRegistros } from "@/lib/rutinas";
import { logout } from "@/app/login/actions";
import { VideoGuia } from "@/components/VideoGuia";
import { BotonRegistrarActividad } from "@/components/actividades/BotonRegistrarActividad";
import { EntrenamientoDashboard } from "./EntrenamientoDashboard";

export default async function EntrenamientosPage({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string | string[] }>;
}) {
  // ?dia=<id>: la tarjeta del Inicio ("Rami te respondió sobre…") abre ese día. Si no está en el plan, se ignora.
  const { dia: diaPedido } = await searchParams;
  const alumno = await getAlumnoActual();

  if (alumno && !alumno.activo) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 px-4 py-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-surface-high text-blue-light">
          <Lock className="h-6 w-6" />
        </span>
        <h1 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
          Cuenta dada de baja
        </h1>
        <p className="text-body">Tu acceso fue desactivado. Consultá con el profe para reactivarlo.</p>
        <form action={logout}>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-full border border-surface-high px-4 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
          >
            <LogOut className="h-3.5 w-3.5" />
            Salir
          </button>
        </form>
      </main>
    );
  }

  const plan = await getPlanAlumno(alumno);
  const ejerciciosDelPlan = plan.semanas.flatMap((s) =>
    s.dias.flatMap((d) => d.bloques.flatMap((b) => b.ejercicios.map((e) => e.ejercicioId))),
  );
  const ultimosRegistros = alumno ? await getUltimosRegistros(alumno.id, ejerciciosDelPlan) : {};

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pb-10 md:max-w-2xl lg:max-w-6xl lg:px-8">
      <EntrenamientoDashboard
        plan={plan}
        ultimosRegistros={ultimosRegistros}
        periodoInicio={alumno?.periodoInicio ?? null}
        periodoFin={alumno?.periodoFin ?? null}
        hoyISO={fechaISO(hoyArgentina())}
        alumnoId={alumno?.id ?? null}
        nombreAlumno={alumno?.nombre}
        diaInicialId={typeof diaPedido === "string" ? diaPedido : null}
      />

      {/* Atajo a la misma hoja de Historial, y el video de cómo se usa. */}
      <div className="flex flex-wrap items-center justify-center gap-3 lg:justify-start">
        {alumno && <BotonRegistrarActividad hoyISO={fechaISO(hoyArgentina())} variante="discreto" />}
        <VideoGuia idVideo="9Oejt3lvvNg" titulo="Cómo funciona Entrenamientos" tono="rojo" />
      </div>
    </main>
  );
}
