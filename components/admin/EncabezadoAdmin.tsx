import type { ReactNode } from "react";

/**
 * Encabezado de las páginas del panel admin: eyebrow, título, descripción y,
 * opcionalmente, acciones. Centrado en mobile y a la izquierda desde `lg`,
 * igual que el lado del alumno; las acciones van debajo en mobile y a la
 * derecha en desktop. "Salir" no va acá: está en la navegación.
 */
export function EncabezadoAdmin({
  eyebrow = "Admin",
  titulo,
  descripcion,
  acciones,
}: {
  eyebrow?: string;
  titulo: string;
  descripcion?: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
      <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">{eyebrow}</p>
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink lg:text-5xl">{titulo}</h1>
        {descripcion && <p className="max-w-2xl text-body">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap justify-center gap-2 lg:shrink-0 lg:justify-end">{acciones}</div>}
    </header>
  );
}
