import { Info } from "lucide-react";

export function DisclaimerNutricion() {
  return (
    <aside className="flex items-start gap-2.5 rounded-lg border border-surface-high px-4 py-3 text-xs leading-relaxed text-muted">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-verde-light" />
      <p>
        Las recetas y recomendaciones de esta sección son orientativas y tienen como objetivo brindar ideas
        para organizar la alimentación diaria. No reemplazan el asesoramiento personalizado de un profesional
        de la nutrición.
      </p>
    </aside>
  );
}
