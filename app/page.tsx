import Link from "next/link";
import { CalendarDays, Dumbbell } from "lucide-react";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-10 px-4 py-8 sm:py-12 lg:max-w-4xl lg:flex-row lg:items-center lg:gap-20">
      <header className="flex flex-col gap-3 text-center lg:flex-1 lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Turnero de antropometría
        </h1>
        <p className="text-body lg:max-w-sm lg:text-lg">
          Reservá tu turno de antropometría o entrá a tu rutina de entrenamiento, todo en un mismo
          lugar.
        </p>
      </header>

      <div className="flex flex-col gap-4 lg:flex-1 lg:max-w-md">
        <p className="text-center text-body lg:text-left">¿Qué querés hacer?</p>
        <Link
          href="/antropometria"
          className="glow-blue flex items-center gap-4 rounded-lg bg-blue p-5 transition-transform hover:-translate-y-0.5"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink">
            <CalendarDays className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Antropometría</span>
            <span className="text-sm text-ink/70">
              Sacá un turno nuevo o gestioná el que ya tenés.
            </span>
          </span>
        </Link>

        <Link
          href="/entrenamientos"
          className="flex items-center gap-4 rounded-lg border border-surface-high bg-transparent p-5 transition-colors hover:border-blue-light"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Dumbbell className="h-6 w-6" />
          </span>
          <span className="flex flex-col text-left">
            <span className="text-lg font-extrabold text-ink">Entrenamientos</span>
            <span className="text-sm text-muted">
              Tu rutina, tu progresión y el historial de entrenamientos.
            </span>
          </span>
        </Link>
      </div>
    </main>
  );
}
