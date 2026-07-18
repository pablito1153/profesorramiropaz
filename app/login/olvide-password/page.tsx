import Link from "next/link";
import { KeyRound } from "lucide-react";
import { OlvidePasswordForm } from "./OlvidePasswordForm";

export default function OlvidePasswordPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-4 py-8 sm:py-12 lg:max-w-3xl lg:flex-row lg:items-center lg:gap-16">
      <header className="flex flex-col items-center gap-3 text-center lg:flex-1 lg:items-start lg:text-left">
        <span className="glow-blue flex h-14 w-14 items-center justify-center rounded-lg bg-blue text-ink">
          <KeyRound className="h-6 w-6" />
        </span>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Recuperar acceso
        </h1>
        <p className="text-body lg:max-w-sm lg:text-lg">
          Ingresá tu email y te mandamos un link para elegir una contraseña nueva.
        </p>
      </header>

      <div className="flex w-full flex-col gap-4 lg:flex-1 lg:max-w-sm">
        <OlvidePasswordForm />

        <Link
          href="/login"
          className="text-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
        >
          Volver a ingresar
        </Link>
      </div>
    </main>
  );
}
