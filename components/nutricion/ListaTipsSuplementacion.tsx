import { Lightbulb } from "lucide-react";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";
import { TipDesplegable } from "@/components/nutricion/TipDesplegable";

/**
 * Tips de la página de Suplementación. A diferencia de `TipsNutricion`, acá los
 * grupos no viven detrás de un acordeón cerrado: en Contenido los tips compiten
 * con el IMC y las recetas, pero en esta página son el contenido principal y
 * esconderlos sería enterrarlos. Cada tip suelto sigue siendo desplegable, que
 * es lo que mantiene escaneable una lista larga de suplementos.
 */
export function ListaTipsSuplementacion({ tips }: { tips: TipNutricion[] }) {
  if (tips.length === 0) return null;

  const grupos = agruparTipsPorCategoria(tips);

  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-lg font-extrabold text-ink">Recomendaciones</h2>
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
    </section>
  );
}
