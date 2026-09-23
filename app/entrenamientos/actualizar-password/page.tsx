import Link from "next/link";
import { RecuperarSesion } from "./RecuperarSesion";

export default function ActualizarPasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-4 py-8 sm:py-12 lg:max-w-3xl lg:flex-row lg:items-center lg:gap-16">
      <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left lg:flex-1">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Nueva contraseña
        </h1>
        <p className="text-body lg:max-w-sm lg:text-lg">
          Elegí la contraseña que vas a usar de acá en adelante.
        </p>
      </header>

      <div className="flex w-full flex-col gap-6 lg:flex-1 lg:max-w-sm">
        <RecuperarSesion />

        <Link
          href="/entrenamientos"
          className="text-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
        >
          Ir a tus entrenamientos
        </Link>
      </div>
    </main>
  );
}
