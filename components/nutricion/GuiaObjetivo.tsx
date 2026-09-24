"use client";

import { useId, useState } from "react";
import { ChevronDown, Compass, Lightbulb } from "lucide-react";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { TextoTip } from "@/components/nutricion/TextoTip";

type TipGuia = { id: string; titulo: string; contenido: string };

function TipObjetivo({ tip, abierto, onAlternar }: { tip: TipGuia; abierto: boolean; onAlternar: () => void }) {
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  return (
    <li className="rounded-lg bg-surface-high/70 transition-colors hover:bg-surface-high">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={onAlternar}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-verde/30 text-verde-light">
          <Lightbulb className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-ink">{tip.titulo}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <TextoTip texto={tip.contenido} className="px-3 pb-3.5 pl-[3.75rem]" />
        </div>
      )}
    </li>
  );
}

/**
 * Guía de la página de un objetivo: en qué consiste (texto fijo de
 * lib/guia-objetivo.ts) y sus "Tips para tu objetivo" (de la base, se editan
 * desde el admin). Plegada de entrada, como "Tips generales", para no empujar
 * las recetas hacia abajo; adentro, un solo tip abierto a la vez.
 */
export function GuiaObjetivo({ explicacion, tips }: { explicacion: string | null; tips: TipGuia[] }) {
  const [abierto, setAbierto] = useState(false);
  const [tipAbierto, setTipAbierto] = useState<string | null>(null);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  if (!explicacion && tips.length === 0) return null;

  return (
    <section className="relative overflow-hidden rounded-lg border border-surface-high bg-surface">
      {/* Brillo verde de fondo, el mismo que "Tips generales". */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgb(63_107_76_/_32%),transparent_55%)]"
      />
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="group relative flex w-full cursor-pointer items-center gap-4 rounded-lg p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-verde-light"
      >
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-verde text-ink shadow-[0_8px_24px_-8px_rgb(63_107_76_/_45%)] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${
            abierto ? "rotate-0" : "-rotate-6 group-hover:rotate-0"
          }`}
        >
          <Compass className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Guía</span>
          <span className="mt-1 block font-display text-3xl uppercase leading-[0.9] tracking-tight text-ink">
            Tips para tu objetivo
          </span>
          <span className="mt-1.5 block text-xs font-semibold text-muted">
            {explicacion ? "En qué consiste" : ""}
            {explicacion && tips.length > 0 ? " · " : ""}
            {tips.length > 0 ? `${tips.length} ${tips.length === 1 ? "tip" : "tips"}` : ""}
          </span>
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high/80 text-muted transition-colors group-hover:text-verde-light">
          <ChevronDown className={`h-5 w-5 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
        </span>
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="relative overflow-hidden">
          <div className="flex flex-col gap-5 px-5 pb-5">
            {explicacion && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-verde-light">En qué consiste</h3>
                <TextoTip texto={explicacion} />
              </div>
            )}
            {tips.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-verde-light">Tips</h3>
                <ul className="flex flex-col gap-2">
                  {tips.map((tip) => (
                    <TipObjetivo
                      key={tip.id}
                      tip={tip}
                      abierto={tipAbierto === tip.id}
                      onAlternar={() => setTipAbierto((actual) => (actual === tip.id ? null : tip.id))}
                    />
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
