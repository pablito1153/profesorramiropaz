import Link from "next/link";
import { ArrowLeft, Dumbbell } from "lucide-react";

export default function EntrenamientosPage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-8 px-4 py-8 sm:py-12">
      <header className="flex flex-col gap-2">
        <Link
          href="/"
          className="flex items-center gap-1.5 self-start text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Inicio
        </Link>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Entrenamientos
        </h1>
      </header>

      <div className="flex flex-col items-center gap-4 rounded-lg bg-surface p-12 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-high text-blue-light">
          <Dumbbell className="h-6 w-6" />
        </span>
        <div>
          <p className="font-bold text-ink">Muy pronto</p>
          <p className="mt-1 text-sm text-muted">
            Acá vas a poder ver la rutina que te cargó el profe, tu progresión y el historial de
            tus entrenamientos.
          </p>
        </div>
      </div>
    </main>
  );
}
