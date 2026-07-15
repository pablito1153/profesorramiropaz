import Link from "next/link";
import { ArrowLeft, CalendarPlus, Search } from "lucide-react";

export default function AntropometriaHome() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-10 px-4 py-8 sm:py-12">
      <header className="flex flex-col gap-2 text-center">
        <Link
          href="/"
          className="flex items-center gap-1.5 self-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Inicio
        </Link>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Turnos de antropometría
        </h1>
        <p className="text-body">¿Qué querés hacer?</p>
      </header>

      <div className="flex flex-col gap-4">
        <Link
          href="/turnos"
          className="glow-blue flex items-center gap-4 rounded-lg bg-blue p-5 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink">
            <CalendarPlus className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Nuevo turno</span>
            <span className="text-sm text-ink/70">
              Elegí día y horario en menos de un minuto.
            </span>
          </span>
        </Link>

        <Link
          href="/turnos/mi-turno"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Search className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Gestionar turno</span>
            <span className="text-sm text-muted">
              Consultá, cambiá de horario o cancelá tu turno reservado.
            </span>
          </span>
        </Link>
      </div>
    </main>
  );
}
