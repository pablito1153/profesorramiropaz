import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, History, Trophy } from "lucide-react";
import { getAlumnoActual } from "@/lib/alumnos";
import { getCalendarioActividad, getHistorialEjercicios, getPeriodosArchivadosAlumno } from "@/lib/rutinas";
import { formatearValorRegistrado } from "@/lib/repeticiones";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { CalendarioActividad } from "./CalendarioActividad";
import { PeriodosAnteriores } from "./PeriodosAnteriores";

function fechaLegible(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  const texto = d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export default async function HistorialPage() {
  const alumno = await getAlumnoActual();
  if (!alumno || !alumno.activo) redirect("/entrenamientos");

  const [historial, calendario, periodosAnteriores] = await Promise.all([
    getHistorialEjercicios(alumno.id),
    getCalendarioActividad(alumno.id),
    getPeriodosArchivadosAlumno(alumno.id),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-8 sm:py-12 lg:max-w-2xl">
      <header className="flex flex-col gap-2">
        <Link
          href="/entrenamientos"
          className="flex w-fit items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-celeste-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver
        </Link>
        <h1 className="flex items-center gap-2 font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          <History className="h-8 w-8 text-celeste-light" />
          Historial
        </h1>
        <p className="text-body">Peso y repeticiones que registraste en cada ejercicio, sesión por sesión.</p>
      </header>

      <CalendarioActividad hoyISO={calendario.hoyISO} dias={calendario.dias} />

      <PeriodosAnteriores periodos={periodosAnteriores} />

      {historial.length === 0 ? (
        <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
          Todavía no registraste ningún entrenamiento.
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {historial.map((h, indice, arr) => (
            <li key={h.ejercicioId}>
              <details
                className="group rounded-lg bg-surface p-4"
                style={estiloGradienteTarjeta(indice, arr.length, RGB_CELESTE)}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                  <span className="font-bold text-ink">{h.nombre}</span>
                  <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-high px-3 py-1 text-xs font-bold text-celeste-light">
                    <Trophy className="h-3.5 w-3.5" />
                    {h.mejorPeso} kg máx
                  </span>
                </summary>

                <div className="mt-3 flex flex-col gap-3 border-t border-surface-high pt-3">
                  {h.sesiones.map((s) => (
                    <div key={s.fecha} className="flex flex-col gap-1.5">
                      <p className="text-xs font-bold uppercase tracking-wide text-muted">
                        {fechaLegible(s.fecha)}
                        {s.alFallo && <span className="text-celeste-light"> · al fallo</span>}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {s.series.map((serie) => (
                          <span
                            key={serie.numeroSerie}
                            className="rounded-md bg-surface-high px-2.5 py-1 text-xs text-body"
                          >
                            {s.sinPeso ? "" : `${serie.peso}kg × `}
                            {formatearValorRegistrado(serie.repeticiones, s)}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
