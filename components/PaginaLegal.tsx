import type { ReactNode } from "react";

/**
 * Shell compartido de las páginas legales (/terminos y /privacidad): mismo
 * encabezado, ancho de lectura y ritmo tipográfico para las dos. El repo no
 * usa @tailwindcss/typography, así que el estilo de texto largo vive acá en
 * vez de repetirse en cada página.
 */
export function PaginaLegal({
  titulo,
  actualizado,
  intro,
  children,
}: {
  titulo: string;
  /** Texto libre, tal como figura en el documento (ej: "Julio de 2026"). */
  actualizado: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:py-14">
      <header className="text-center lg:text-left">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-light">Profesor Ramiro Paz</p>
        <h1 className="mt-1 font-display text-4xl uppercase leading-none tracking-tight text-ink sm:text-5xl">
          {titulo}
        </h1>
        <p className="mt-3 text-xs text-muted">
          App de Entrenamientos y Antropometrías · Última actualización: {actualizado}
        </p>
      </header>

      <div className="mt-6 h-px w-full bg-surface-high" />

      <div className="mt-6 text-sm leading-relaxed text-body">{intro}</div>

      <div className="mt-10 flex flex-col gap-8">{children}</div>
    </main>
  );
}

export function SeccionLegal({
  numero,
  titulo,
  children,
}: {
  numero: number;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-bold text-ink">
        <span className="text-blue-light">{numero}.</span> {titulo}
      </h2>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-body">{children}</div>
    </section>
  );
}

export function ListaLegal({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-blue-light">{children}</ul>;
}

/** Los recuadros destacados del documento original (el "IMPORTANTE" y el de confidencialidad). */
export function Destacado({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border-l-2 border-blue-light bg-surface p-4 text-sm leading-relaxed text-body">
      {children}
    </div>
  );
}
