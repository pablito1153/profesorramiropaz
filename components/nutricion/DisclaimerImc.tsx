import { Info } from "lucide-react";

/** Misma estética que DisclaimerNutricion, aclaración propia del módulo de IMC. */
export function DisclaimerImc() {
  return (
    <aside className="flex items-start gap-2.5 rounded-lg border border-surface-high px-4 py-3 text-xs leading-relaxed text-muted">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-verde-light" />
      <p>
        El IMC es un indicador general, calculado con la fórmula y los rangos estándar para adultos (solo peso y
        altura), y no reemplaza una evaluación de composición corporal ni un diagnóstico profesional.
      </p>
    </aside>
  );
}
