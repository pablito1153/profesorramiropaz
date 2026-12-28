import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { Check, Dumbbell, Timer } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado, EntrenamientoDia } from "@/lib/rutinas";
import { esCronometrada, etiquetaBloque, prescripcion } from "@/lib/bloques-cronometrados";
import { formatearRepeticiones } from "@/lib/repeticiones";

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
    <div className="por-partes relative flex flex-col gap-2 lg:max-w-[48%]">
      <p className="text-base font-semibold text-ink/90">
        Día {dia.numeroDia}, semana {numeroSemana}
      </p>
      <h1
        className={`font-display leading-[0.95] [overflow-wrap:anywhere] ${
          nombre.length > 22 ? "text-4xl lg:text-5xl" : "text-[clamp(2.75rem,13.5vw,4rem)] lg:text-7xl"
        }`}
      >
        {nombre}
      </h1>
      {children}
    </div>
  );
}

/** Los días de una semana, todos a la vista. Un bloque se corre hasta el elegido. */
export function TiraDias({
  dias,
  elegidoId,
  etiqueta,
  children,
}: {
  dias: EntrenamientoDia[];
  elegidoId: string | null;
  /** Cuando son enlaces: el nombre de la navegación. */
  etiqueta?: string;
  children: ReactNode;
}) {
  const elegido = dias.findIndex((d) => d.id === elegidoId);
  const Caja = etiqueta ? "nav" : "div";
  return (
    <Caja aria-label={etiqueta} className="tira-dias" style={{ "--dias": dias.length, "--elegido": Math.max(0, elegido) } as CSSProperties}>
      {elegido >= 0 && <i aria-hidden="true" className="tira-dias-elegido" />}
      {children}
    </Caja>
  );
}

export function claseDia(elegido: boolean): string {
  return `relative flex min-w-0 flex-col items-center gap-1 px-1 pb-3.5 pt-5 text-center outline-none transition-colors focus-visible:underline lg:px-4 ${
    elegido ? "text-ink" : "text-body hover:text-ink"
  }`;
}

export function ContenidoDia({ dia, teToca }: { dia: EntrenamientoDia; teToca: boolean }) {
  const hecho = Boolean(dia.sesion);
  return (
    <>
      <span className="font-display text-xl leading-none">Día {dia.numeroDia}</span>
      <span
        className={`flex max-w-full items-center gap-1 text-sm font-semibold leading-tight ${
          hecho ? "text-emerald-400" : teToca ? "text-blue-light" : "text-muted"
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

/** "4×10", "10-8-8-6", "3×40s", "2 series" (drop set). Lo de "por lado" y las bajadas va aparte, escrito. */
export function objetivoCorto(ej: EjercicioPlanificado): string {
  if (ej.bajadas) return `${ej.series} ${ej.series === 1 ? "serie" : "series"}`;
  const opciones = { tipoMedida: ej.tipoMedida, unidadTiempo: ej.unidadTiempo, alFallo: ej.alFallo };
  return formatearRepeticiones(ej.series, ej.repeticiones, opciones).replace("x", "×");
}

/** La primera foto o video del ejercicio, en chico. */
export function Miniatura({ ejercicio, className = "" }: { ejercicio: EjercicioPlanificado; className?: string }) {
  const media = ejercicio.media[0];
  return (
    <span aria-hidden="true" className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-surface-high text-muted ${className}`}>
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
              <h3 className="font-display text-2xl leading-none text-ink">{bloque.nombre}</h3>
              <span className="flex items-center gap-1.5 text-sm text-muted">
                {esCronometrada(bloque.modalidad) && <Timer className="h-4 w-4 text-ambar-light" />}
                {detalleBloque(bloque)}
              </span>
            </div>
            <ul className="flex flex-col">
              {bloque.ejercicios.map((ej) => (
                <li key={ej.id} className="aparece">
                  {fila(
                    bloque,
                    <>
                      <Miniatura ejercicio={ej} className="h-15 w-15" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="line-clamp-2 text-lg font-bold leading-tight text-ink">{ej.nombre}</span>
                        {(ej.bajadas || ej.porLado) && (
                          <span className="text-sm text-muted">{ej.bajadas ? `Drop set de ${ej.bajadas.split("-").length} bajadas` : "Por lado"}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-right font-display text-2xl leading-none text-ink">
                        {esCronometrada(bloque.modalidad) ? prescripcion(ej) : objetivoCorto(ej)}
                      </span>
                    </>,
                    "-mx-2 flex items-center gap-3 rounded-[14px] p-2 outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-blue-light",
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
        className={`shrink-0 rounded-[10px] object-cover ${chica ? "h-9 w-9" : "h-12 w-12"}`}
      />
      <div className={`min-w-0 rounded-[14px] bg-surface-high px-4 text-ink ${chica ? "py-2 text-sm" : "py-3 text-base"}`}>
        {titulo && <p className="text-sm font-bold text-muted">{titulo}</p>}
        <div className="whitespace-pre-line break-words leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
