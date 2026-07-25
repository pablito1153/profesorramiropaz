import Link from "next/link";
import { ClipboardList, Lock, LogOut } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { getDetalleSemana, getResumenEntrenamiento, getUltimosRegistros } from "@/lib/rutinas";
import { logout } from "@/app/login/actions";
import { CambiarPassword } from "./CambiarPassword";
import { EntrenamientoDashboard } from "./EntrenamientoDashboard";

export default async function EntrenamientosPage() {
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

  const resumen = await getResumenEntrenamiento(alumno);
  const { planPorFecha, sesionesPorFecha } = alumno
    ? await getDetalleSemana(
        alumno.id,
        resumen.semana.map((d) => d.fecha),
      )
    : { planPorFecha: {}, sesionesPorFecha: {} };

  const ejerciciosHoy = (planPorFecha[resumen.hoyISO] ?? []).flatMap((b) => b.ejercicios.map((e) => e.ejercicioId));
  const ultimosRegistros = alumno
    ? await getUltimosRegistros(alumno.id, ejerciciosHoy, resumen.hoyISO)
    : {};

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
            Entrenamientos
          </h1>
          {alumno && (
            <form action={logout}>
              <button
                type="submit"
                className="flex shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
              >
                <LogOut className="h-3.5 w-3.5" />
                Salir
              </button>
            </form>
          )}
        </div>
        {alumno && <p className="text-body">Hola, {alumno.nombre}.</p>}
      </header>

      <EntrenamientoDashboard
        resumen={resumen}
        planPorFecha={planPorFecha}
        sesionesPorFecha={sesionesPorFecha}
        ultimosRegistros={ultimosRegistros}
        periodoInicio={alumno?.periodoInicio ?? null}
        periodoFin={alumno?.periodoFin ?? null}
      />

      {alumno && (
        <div className="flex flex-col items-center gap-3">
          <Link
            href="/entrenamientos/cuestionario"
            className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Mis datos
          </Link>
          <CambiarPassword />
        </div>
      )}
    </main>
  );
}
