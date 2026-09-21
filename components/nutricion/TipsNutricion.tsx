import { ChevronDown, Lightbulb } from "lucide-react";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";

/**
 * Card de tips de la pestaña "Contenido" de Nutrición. Server Component
 * puro: tanto el plegado de la card entera como el de cada tip usan
 * <details>/<summary> nativo, sin estado de React. No se renderiza si no
 * hay tips publicados (evita un estado vacío innecesario en una pantalla
 * que ya tiene IMC y recetas).
 */
export function TipsNutricion({ tips }: { tips: TipNutricion[] }) {
  if (tips.length === 0) return null;

  const grupos = agruparTipsPorCategoria(tips);

  return (
    <details open className="group rounded-lg border border-surface-high bg-surface p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 marker:hidden">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Consejos</p>
          <h2 className="mt-1 text-lg font-extrabold text-ink">Tips</h2>
        </div>
        <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>

      <div className="mt-5 flex flex-col gap-5">
        {grupos.map((grupo) => (
          <div key={grupo.categoria} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-celeste-light">
              <Lightbulb className="h-3.5 w-3.5" />
              {grupo.categoria}
            </h3>
            <div className="flex flex-col gap-2">
              {grupo.tips.map((tip) => (
                <details key={tip.id} className="group rounded-lg bg-surface-high px-4 py-3 open:pb-3.5">
                  <summary className="cursor-pointer list-none text-sm font-bold text-ink marker:hidden">
                    {tip.titulo}
                  </summary>
                  <p className="mt-2 text-sm text-body">{tip.contenido}</p>
                </details>
              ))}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
