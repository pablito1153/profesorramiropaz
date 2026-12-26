import Image from "next/image";
import type { ReactNode } from "react";
import type { Ejercicio } from "@/lib/personaje";
import { Movimiento, type Toma } from "./Movimiento";
import { Personaje } from "./Personaje";
import { SobreProfe } from "./SobreProfe";

/**
 * Lo que abre cada pantalla del alumno. Con `toma`, gente entrenando de verdad:
 * a pantalla completa en el celular y, en compu, a la derecha con un corte en
 * diagonal. El fondo va en una capa aparte (ver `.portada-fondo` en
 * globals.css): un z-index en el contenedor taparía los diálogos `fixed` que se
 * abren desde adentro.
 */
export function Portada({
  toma,
  personaje,
  verde = false,
  celeste = false,
  className = "",
  children,
}: {
  toma?: Toma;
  /** El personaje de RP haciendo este ejercicio, en lugar de un video. */
  personaje?: Ejercicio;
  verde?: boolean;
  /** El fondo de Historial en compu. */
  celeste?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <header
      className={`relative -mx-4 overflow-hidden px-4 pb-6 pt-[calc(1rem+env(safe-area-inset-top))] text-ink sm:mx-0 sm:mt-6 sm:rounded-2xl sm:px-6 lg:p-10 ${className}`}
    >
      <div aria-hidden="true" className={`portada-fondo ${verde ? "portada-fondo-verde" : celeste ? "portada-fondo-celeste" : ""} ${toma || verde ? "" : "portada-fondo-lisa"}`}>
        {personaje && <Personaje key={personaje} ejercicio={personaje} />}
        {(toma || verde) && (
          <div className="portada-media">
            {toma ? (
              <Movimiento toma={toma} />
            ) : (
              <Image src="/objetivos/mantenimiento.webp" alt="" fill sizes="(min-width: 1024px) 640px, 100vw" priority className="object-cover" />
            )}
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
  verde?: boolean;
  toma?: Toma;
  children?: ReactNode;
}) {
  return (
    <Portada verde={verde} toma={toma}>
      <div className="relative flex justify-end">
        <SobreProfe />
      </div>
      <div className="relative mt-14 flex flex-col gap-2 lg:mt-6 lg:max-w-[46%]">
        <h1 className="font-display text-6xl uppercase leading-[0.9] lg:text-7xl">{titulo}</h1>
        {bajada && <p className="text-base text-ink/90">{bajada}</p>}
      </div>
      {children && <div className="relative mt-4">{children}</div>}
    </Portada>
  );
}
