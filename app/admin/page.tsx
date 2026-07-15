import Link from "next/link";
import { CalendarDays, Dumbbell } from "lucide-react";

export default function AdminHome() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-10 px-4 py-8 sm:py-12">
      <header className="flex flex-col gap-2 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Panel del profesor
        </h1>
        <p className="text-body">¿Qué panel querés abrir?</p>
      </header>

      <div className="flex flex-col gap-4">
        <Link
          href="/admin/turnos"
          className="glow-blue flex items-center gap-4 rounded-lg bg-blue p-5 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink">
            <CalendarDays className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Antropometrías</span>
            <span className="text-sm text-ink/70">
              Días de atención, turnos reservados e historial.
            </span>
          </span>
        </Link>

        <Link
          href="/admin/entrenamientos"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Dumbbell className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Entrenamientos</span>
            <span className="text-sm text-muted">
              Cargá rutinas y seguí la progresión de tus alumnos.
            </span>
          </span>
        </Link>
      </div>
    </main>
  );
}
