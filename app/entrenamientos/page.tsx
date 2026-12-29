import { redirect } from "next/navigation";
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

  // Paciente de antropometría: no tiene rutina, lo suyo está en Historial.
  if (alumno?.soloAntropometria) redirect("/entrenamientos/historial");

  const plan = await getPlanAlumno(alumno);
  const ejerciciosDelPlan = plan.semanas.flatMap((s) =>
    s.dias.flatMap((d) => d.bloques.flatMap((b) => b.ejercicios.map((e) => e.ejercicioId))),
  );
  const ultimosRegistros = alumno ? await getUltimosRegistros(alumno.id, ejerciciosDelPlan) : {};

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2 text-center lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Entrenamientos
        </h1>
        {alumno && <p className="text-body">Hola, {alumno.nombre}.</p>}
        <div className="flex justify-center lg:justify-start">
          <VideoGuia idVideo="9Oejt3lvvNg" titulo="Cómo funciona Entrenamientos" tono="rojo" />
        </div>
      </header>

      <EntrenamientoDashboard
        plan={plan}
        ultimosRegistros={ultimosRegistros}
        periodoInicio={alumno?.periodoInicio ?? null}
        periodoFin={alumno?.periodoFin ?? null}
        hoyISO={fechaISO(hoyArgentina())}
        alumnoId={alumno?.id ?? null}
        nombreAlumno={alumno?.nombre ?? ""}
        diaInicialId={typeof diaPedido === "string" ? diaPedido : null}
      />

      {/* Atajo a la misma hoja de Historial: el alumno entra acá todos los días. */}
      {alumno && (
        <div className="flex justify-center lg:justify-start">
          <BotonRegistrarActividad hoyISO={fechaISO(hoyArgentina())} variante="discreto" />
        </div>
      )}
    </main>
  );
}
