import Image from "next/image";
import type { ReactNode } from "react";
import { Check, Dumbbell, Timer } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado, EntrenamientoDia } from "@/lib/rutinas";
import { esCronometrada, etiquetaBloque, prescripcion } from "@/lib/bloques-cronometrados";
import { formatearObjetivo } from "@/lib/repeticiones";

/**
 * El título del día en grande: el nombre que le puso el profe ("Tren superior")
 * o, si no le puso ninguno, una frase. Qué día es queda siempre arriba.
 */
export function TituloDia({
  dia,
  numeroSemana,
  frase,
  children,
}: {
  dia: EntrenamientoDia;
  numeroSemana: number;
  /** Lo que se lee si el profe no le puso nombre (ver `fraseDelDia`). */
  frase: string;
  children?: ReactNode;
}) {
  const nombre = dia.nombre?.trim() || frase;
  return (
    <div className="relative flex flex-col gap-2 lg:max-w-[48%]">
      <p className="text-base font-semibold text-ink/90">
        Día {dia.numeroDia}, semana {numeroSemana}
      </p>
      <h1
        className={`font-display uppercase leading-[0.86] [overflow-wrap:anywhere] ${
          nombre.length > 22 ? "text-5xl lg:text-6xl" : "text-[clamp(3.5rem,18vw,5rem)] lg:text-8xl"
        }`}
      >
        {nombre}
      </h1>
      {children}
    </div>
  );
}

/** Contenedor de los días de una semana: todos a la vista, del mismo ancho. */
export const TIRA_DIAS = "grid auto-cols-fr grid-flow-col gap-1.5 lg:gap-3";

export function claseDia(elegido: boolean): string {
  return `flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-1 py-2.5 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink lg:items-start lg:px-4 lg:py-3 lg:text-left ${
    elegido ? "bg-ink text-night" : "bg-surface text-ink hover:bg-surface-high"
  }`;
}

export function ContenidoDia({ dia, elegido, teToca }: { dia: EntrenamientoDia; elegido: boolean; teToca: boolean }) {
  const hecho = Boolean(dia.sesion);
  return (
    <>
      <span className="font-display text-2xl uppercase leading-none">Día {dia.numeroDia}</span>
      <span
        className={`flex max-w-full items-center gap-1 text-xs font-semibold ${
          hecho ? (elegido ? "text-emerald-700" : "text-emerald-400") : teToca ? (elegido ? "text-blue" : "text-blue-light") : elegido ? "text-night/70" : "text-muted"
        }`}
      >
        {hecho && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />}
        {hecho ? "Hecho" : teToca ? "Te toca" : "Por hacer"}
      </span>
      {dia.nombre && <span className="hidden max-w-full truncate text-sm lg:block">{dia.nombre}</span>}
    </>
  );
}

export function contarEjercicios(bloques: BloquePlanificado[]): number {
  return bloques.reduce((suma, b) => suma + b.ejercicios.length, 0);
}

export function detalleBloque(bloque: BloquePlanificado): string {
  if (esCronometrada(bloque.modalidad)) return etiquetaBloque(bloque, bloque.ejercicios);
  return `${bloque.ejercicios.length} ${bloque.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`;
}

/** La primera foto o video del ejercicio, en chico. */
export function Miniatura({ ejercicio, className = "" }: { ejercicio: EjercicioPlanificado; className?: string }) {
  const media = ejercicio.media[0];
  return (
    <span aria-hidden="true" className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-high text-muted ${className}`}>
      {media ? (
        <Image
          src={media.tipo === "imagen" ? media.url : `https://img.youtube.com/vi/${media.url}/mqdefault.jpg`}
          alt=""
          fill
          unoptimized={media.tipo !== "imagen"}
          sizes="112px"
          className="object-cover"
        />
      ) : (
        <Dumbbell className="h-5 w-5" />
      )}
    </span>
  );
}

/** Todos los ejercicios del día por bloque, con su miniatura: lo que viene, de un vistazo. */
export function ResumenSesion({
  bloques,
  fila,
}: {
  bloques: BloquePlanificado[];
  fila: (bloque: BloquePlanificado, contenido: ReactNode, clase: string) => ReactNode;
}) {
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
      {bloques
        .filter((b) => b.ejercicios.length > 0)
        .map((bloque) => (
          <section key={bloque.id} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 pb-2">
              <h3 className="font-display text-2xl uppercase leading-none text-ink">{bloque.nombre}</h3>
              <span className="flex items-center gap-1.5 text-sm text-muted">
                {esCronometrada(bloque.modalidad) && <Timer className="h-4 w-4 text-ambar-light" />}
                {detalleBloque(bloque)}
              </span>
            </div>
            <ul className="flex flex-col">
              {bloque.ejercicios.map((ej) => (
                <li key={ej.id}>
                  {fila(
                    bloque,
                    <>
                      {/* Parada: casi todos los videos son verticales y así se ve a la persona, no las bandas. */}
                      <Miniatura ejercicio={ej} className="h-16 w-12" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="line-clamp-2 font-bold leading-snug text-ink">{ej.nombre}</span>
                        <span className="text-sm text-muted">
                          {esCronometrada(bloque.modalidad)
                            ? prescripcion(ej)
                            : formatearObjetivo(ej.series, ej.repeticiones, {
                                porLado: ej.porLado,
                                tipoMedida: ej.tipoMedida,
                                unidadTiempo: ej.unidadTiempo,
                                alFallo: ej.alFallo,
                                bajadas: ej.bajadas,
                              })}
                        </span>
                      </span>
                    </>,
                    "-mx-2 flex items-center gap-3 rounded-xl p-2 outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-blue-light",
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

/** Lo que dice Rami, con su cara: la nota antes de empezar o la indicación de un ejercicio. */
export function TarjetaRami({ titulo, chica = false, children }: { titulo?: string; chica?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Image
        src="/email/rami.jpg"
        alt={titulo ? "" : "Rami"}
        width={48}
        height={48}
        className={`shrink-0 rounded-full object-cover ${chica ? "h-9 w-9" : "h-12 w-12"}`}
      />
      <div className={`min-w-0 rounded-2xl rounded-tl-sm bg-surface-high px-4 text-ink ${chica ? "py-2 text-sm" : "py-3 text-base"}`}>
        {titulo && <p className="text-sm font-bold text-muted">{titulo}</p>}
        <div className="whitespace-pre-line break-words leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
