import type { ReactNode } from "react";
import type { Ejercicio } from "@/lib/personaje";
import { Bowl } from "./Bowl";
import { Movimiento, type Toma } from "./Movimiento";
import { Personaje } from "./Personaje";
import { SobreProfe } from "./SobreProfe";

/**
 * Lo que abre cada pantalla del alumno. De fondo va un modelo 3D (el personaje,
 * el bowl o las barras del Historial) o, con `toma`, gente entrenando de
 * verdad. El fondo va en una capa aparte (ver `.portada-fondo` en globals.css):
 * un z-index en el contenedor taparía los diálogos `fixed` que se abren desde
 * adentro.
 */
export function Portada({
  toma,
  personaje,
  fondo,
  className = "",
  children,
}: {
  toma?: Toma;
  /** El personaje de RP haciendo este ejercicio. */
  personaje?: Ejercicio;
  /** Otro modelo 3D (ver `Modelo3D`). */
  fondo?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <header
      className={`portada relative -mx-4 overflow-hidden px-4 pb-6 pt-[calc(1rem+env(safe-area-inset-top))] text-ink sm:mx-0 sm:mt-6 sm:rounded-2xl sm:px-6 lg:p-10 ${className}`}
    >
      <div aria-hidden="true" className={`portada-fondo ${toma ? "" : "portada-fondo-lisa"}`}>
        {personaje ? <Personaje key={personaje} ejercicio={personaje} /> : fondo}
        {toma && (
          <div className="portada-media">
            <Movimiento toma={toma} />
          </div>
        )}
      </div>
      {children}
    </header>
  );
}

/** Portada corta: título, una línea y el globo de la conversación. */
export function PortadaTitulo({
  titulo,
  bajada,
  verde = false,
  toma,
  children,
}: {
  titulo: string;
  bajada?: string;
  /** Las pantallas de Nutrición: el bowl con frutas. */
  verde?: boolean;
  toma?: Toma;
  children?: ReactNode;
}) {
  return (
    <Portada fondo={verde ? <Bowl /> : undefined} toma={toma} className={verde ? "personaje-petiso lg:min-h-80" : ""}>
      <div className="pointer-events-none relative flex justify-end *:pointer-events-auto">
        <SobreProfe />
      </div>
      <div
        className={`por-partes pointer-events-none relative flex flex-col gap-2 lg:mt-6 lg:max-w-[46%] ${verde ? "mt-[calc(var(--alto-personaje)+1.5rem)]" : "mt-14"}`}
      >
        <h1 className="font-display text-5xl leading-[0.95] lg:text-6xl">{titulo}</h1>
        {bajada && <p className="text-base text-ink/90">{bajada}</p>}
      </div>
      {children && <div className="pointer-events-none relative mt-4 *:pointer-events-auto lg:max-w-[46%]">{children}</div>}
    </Portada>
  );
}
