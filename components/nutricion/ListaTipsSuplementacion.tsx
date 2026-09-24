import { HeartPulse, Info, Package, Pill, Zap, type LucideIcon } from "lucide-react";
import { agruparTipsPorCategoria } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";
import { normalizarTexto } from "@/lib/texto";
import { TipDesplegable } from "@/components/nutricion/TipDesplegable";

/**
 * Ícono de cada familia de suplementos de la nutricionista. Las categorías son
 * texto libre del admin, así que se reconocen por palabra clave; lo
 * desconocido cae en la pastilla.
 */
const ICONOS_FAMILIA: { claves: string[]; icono: LucideIcon }[] = [
  { claves: ["rendimiento"], icono: Zap },
  { claves: ["clinic"], icono: HeartPulse },
  { claves: ["alimento", "deportiv"], icono: Package },
];

function iconoFamilia(categoria: string): LucideIcon {
  const normalizada = normalizarTexto(categoria);
  return ICONOS_FAMILIA.find((f) => f.claves.some((clave) => normalizada.includes(clave)))?.icono ?? Pill;
}

/**
 * Fichas de la página de Suplementación, agrupadas por familia (rendimiento,
 * clínicos, alimentos deportivos, otros). A diferencia de `TipsNutricion`, acá
 * los grupos no viven detrás de un acordeón cerrado: en Contenido los tips
 * compiten con el IMC y las recetas, pero en esta página son el contenido
 * principal y esconderlos sería enterrarlos. Cada ficha sigue siendo
 * desplegable, que es lo que mantiene escaneable una lista larga.
 *
 * Las dosis se muestran como información general, tal como las escribe la
 * nutricionista; la app nunca las calcula con el peso del alumno (eso ya sería
 * una indicación personalizada).
 */
export function ListaTipsSuplementacion({ tips }: { tips: TipNutricion[] }) {
  if (tips.length === 0) return null;

  const grupos = agruparTipsPorCategoria(tips);

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-extrabold text-ink">Suplementos</h2>
        <p className="text-sm text-body">Qué es cada uno, para qué sirve, cuándo y cuánto se consume.</p>
      </div>

      <aside className="flex items-start gap-2.5 rounded-lg border border-ambar-light/30 bg-ambar-light/5 px-4 py-3 text-xs leading-relaxed text-body">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-ambar-light" />
        <p>
          Es información general, no una indicación para vos. Antes de empezar a tomar un suplemento, consultalo con
          un profesional.
        </p>
      </aside>

      {grupos.map((grupo) => {
        const Icono = iconoFamilia(grupo.categoria);
        return (
          <div key={grupo.categoria} className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-celeste-light">
              <Icono className="h-3.5 w-3.5" />
              {grupo.categoria}
            </h3>
            <div className="flex flex-col gap-2">
              {grupo.tips.map((tip) => (
                <TipDesplegable key={tip.id} titulo={tip.titulo} contenido={tip.contenido} ficha />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
