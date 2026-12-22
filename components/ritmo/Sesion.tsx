import Image from "next/image";
import type { ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import type { BloquePlanificado, EntrenamientoDia } from "@/lib/rutinas";
import { esCronometrada, etiquetaBloque } from "@/lib/bloques-cronometrados";

/** "Día 2" gigante con su nombre y la mancuerna: el centro de la portada del Inicio y de Entrenar. */
export function DiaGigante({ ceja, dia }: { ceja: string; dia: EntrenamientoDia }) {
  return (
    <div className="relative mt-6 min-h-44">
      <Image
        src="/ritmo/mancuerna.webp"
        alt=""
        width={840}
        height={804}
        priority
        className="pointer-events-none absolute -right-10 -top-4 w-56 max-w-none drop-shadow-[-6px_16px_9px_rgb(70_0_11_/_45%)] sm:right-0"
      />
      <p className="relative text-[0.6875rem] font-extrabold uppercase tracking-[0.12em]">{ceja}</p>
      <h1 className="ritmo-inclinado relative mt-6 w-fit font-display text-[clamp(6rem,30vw,7.5rem)] uppercase leading-[0.88] tracking-tight">
        Día {dia.numeroDia}
      </h1>
      {dia.nombre && (
        <p className="relative mt-2 line-clamp-2 max-w-[62%] font-display text-3xl uppercase leading-none tracking-tight">{dia.nombre}</p>
      )}
    </div>
  );
}

/** Clases y textos de la pestaña de un día: hecho (verde), elegido (blanco) o por hacer. */
export function claseDia({ hecho, elegido }: { hecho: boolean; elegido: boolean }): string {
  return `corte flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-2 py-2 text-center text-xs font-semibold ${
    elegido ? "corte-blanco text-night" : hecho ? "corte-verde text-emerald-300" : "corte-tenue text-muted"
  }`;
}

export function ContenidoDia({ dia, elegido, teToca }: { dia: EntrenamientoDia; elegido: boolean; teToca: boolean }) {
  const hecho = Boolean(dia.sesion);
  return (
    <>
      <span className="font-display text-2xl uppercase leading-none">Día {dia.numeroDia}</span>
      <span className={`flex max-w-full items-center gap-1 ${teToca && elegido ? "text-blue" : ""}`}>
        {hecho && <Check className="h-3 w-3 shrink-0" strokeWidth={3} />}
        <span className="truncate">{hecho ? "Hecho" : teToca ? "Te toca" : (dia.nombre ?? "Por hacer")}</span>
      </span>
    </>
  );
}

export function detalleBloque(bloque: BloquePlanificado): string {
  if (esCronometrada(bloque.modalidad)) return etiquetaBloque(bloque, bloque.ejercicios);
  return `${bloque.ejercicios.length} ${bloque.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}`;
}

/** Los bloques del día, numerados. `fila` envuelve cada uno: un link en el Inicio, un botón en Entrenar. */
export function ListaBloques({
  bloques,
  hechos,
  fila,
}: {
  bloques: BloquePlanificado[];
  hechos?: Set<string>;
  fila: (bloque: BloquePlanificado, contenido: ReactNode, clase: string) => ReactNode;
}) {
  const conEjercicios = bloques.filter((b) => b.ejercicios.length > 0);
  const total = conEjercicios.reduce((suma, b) => suma + b.ejercicios.length, 0);
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 pb-2.5">
        <h2 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Tu sesión</h2>
        <span className="text-sm text-muted">
          {total} {total === 1 ? "ejercicio" : "ejercicios"}
        </span>
      </div>
      <ul>
        {conEjercicios.map((bloque, i) => (
          <li key={bloque.id} className="border-t border-surface-high">
            {fila(
              bloque,
              <>
                <span aria-hidden="true" className="ritmo-inclinado w-7 shrink-0 font-display text-2xl leading-none text-blue-light">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1 truncate font-bold text-ink">{bloque.nombre}</span>
                <span className="shrink-0 text-sm text-muted">{detalleBloque(bloque)}</span>
                {hechos?.has(bloque.id) ? (
                  <Check aria-label="Hecho" className="h-4 w-4 shrink-0 text-emerald-300" strokeWidth={3} />
                ) : (
                  <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted" />
                )}
              </>,
              "flex min-h-14 w-full items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-light",
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Lo que dice Rami, con su cara: la nota antes de empezar o la técnica de un ejercicio. */
export function TarjetaRami({ titulo, children, accion }: { titulo: string; children: ReactNode; accion?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-gradient-to-br from-surface-high to-surface p-3">
      <Image src="/email/rami.jpg" alt="" width={44} height={44} className="h-11 w-11 shrink-0 self-start rounded-full object-cover" />
      <div className="min-w-0 flex-1 text-sm leading-relaxed text-body">
        <p className="font-bold text-ink">{titulo}</p>
        <div className="whitespace-pre-line break-words">{children}</div>
      </div>
      {accion}
    </div>
  );
}
