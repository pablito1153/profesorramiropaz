import Link from "next/link";
import { ArrowLeft, Dumbbell } from "lucide-react";

export default function AdminEntrenamientosPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-2">
          <Link
            href="/admin"
            className="flex items-center gap-1.5 self-start text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Admin
          </Link>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
          <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
            Entrenamientos
          </h1>
        </header>

        <div className="flex flex-col items-center gap-4 rounded-lg bg-surface p-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-high text-blue-light">
            <Dumbbell className="h-6 w-6" />
          </span>
          <div>
            <p className="font-bold text-ink">Panel en construcción</p>
            <p className="mt-1 text-sm text-muted">
              Acá vas a poder cargarle rutinas a tus alumnos y ver su progresión e historial de
              entrenamientos.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
