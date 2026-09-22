"use client";

import { useId, useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";

/**
 * Card de tips de la pestaña "Contenido" de Nutrición. No se renderiza si no
 * hay tips publicados (evita un estado vacío innecesario en una pantalla que
 * ya tiene IMC y recetas).
 */
export function TipsNutricion({ tips }: { tips: TipNutricion[] }) {
  const [abierto, setAbierto] = useState(false);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);
  const grupos = agruparTipsPorCategoria(tips);

  if (tips.length === 0) return null;

  return (
    <section className="rounded-lg border border-surface-high bg-surface p-5">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Consejos</p>
          <h2 className="mt-1 text-lg font-extrabold text-ink">Tips</h2>
        </div>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <div className="mt-5 flex flex-col gap-5">
            {grupos.map((grupo) => (
              <div key={grupo.categoria} className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-celeste-light">
                  <Lightbulb className="h-3.5 w-3.5" />
                  {grupo.categoria}
                </h3>
                <div className="flex flex-col gap-2">
                  {grupo.tips.map((tip) => (
                    <TipDesplegable key={tip.id} titulo={tip.titulo} contenido={tip.contenido} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function TipDesplegable({ titulo, contenido }: { titulo: string; contenido: string }) {
  const [abierto, setAbierto] = useState(false);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  return (
    <section className="rounded-lg bg-surface-high px-4 py-3">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="flex w-full items-center justify-between gap-3 rounded-sm text-left text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span>{titulo}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <p className="pt-2 text-sm text-body">{contenido}</p>
        </div>
      )}
    </section>
  );
}
