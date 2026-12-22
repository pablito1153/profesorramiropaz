import type { ReactNode } from "react";

/**
 * Encabezado de las páginas del panel admin: título con la barra inclinada de
 * la marca, descripción y, opcionalmente, acciones. Compacto a propósito: el
 * contenido tiene que empezar lo más arriba posible. Centrado en mobile y a la izquierda desde `lg`,
 * igual que el lado del alumno; las acciones van debajo en mobile y a la
 * derecha en desktop. "Salir" no va acá: está en la navegación.
 */
export function EncabezadoAdmin({
  titulo,
  descripcion,
  acciones,
}: {
  titulo: string;
  descripcion?: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
      <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
        <h1 className="flex items-center gap-3 font-display text-4xl uppercase leading-none tracking-tight text-ink">
          <span aria-hidden="true" className="h-7 w-1.5 shrink-0 -skew-x-[16deg] bg-blue" />
          {titulo}
        </h1>
        {descripcion && <p className="max-w-3xl text-sm text-muted">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap justify-center gap-2 lg:shrink-0 lg:justify-end">{acciones}</div>}
    </header>
  );
}
