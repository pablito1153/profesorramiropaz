import type { ReactNode } from "react";
import { SobreProfe } from "./SobreProfe";

/**
 * La portada de color cortada en diagonal que abre cada pantalla del alumno:
 * de lado a lado en el celular, como tarjeta en compu. El recorte va en una
 * capa de fondo (ver `.ritmo-fondo` en globals.css).
 */
export function Portada({ verde = false, className = "", children }: { verde?: boolean; className?: string; children: ReactNode }) {
  return (
    <header
      data-fuera-de-serie
      className={`relative -mx-4 overflow-x-clip px-5 pb-20 pt-[calc(1.25rem+env(safe-area-inset-top))] text-ink sm:mt-6 sm:pt-5 ${className}`}
    >
      <div aria-hidden="true" className={`ritmo-fondo sm:rounded-t-lg ${verde ? "ritmo-fondo-verde" : ""}`} />
      {children}
    </header>
  );
}

/** Portada corta: título, una línea y el globo de la conversación. */
export function PortadaTitulo({
  titulo,
  bajada,
  verde = false,
  children,
}: {
  titulo: string;
  bajada?: string;
  verde?: boolean;
  children?: ReactNode;
}) {
  return (
    <Portada verde={verde}>
      <div className="relative flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-display text-5xl uppercase leading-[0.95] tracking-tight">{titulo}</h1>
          {bajada && <p className="text-sm text-ink/90">{bajada}</p>}
        </div>
        <SobreProfe />
      </div>
      {children && <div className="relative mt-3">{children}</div>}
    </Portada>
  );
}
