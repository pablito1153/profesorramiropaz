import { Info } from "lucide-react";

/** Las dosis de las fichas son información general, nunca una indicación para el alumno. */
export function AvisoSuplementos() {
  return (
    <aside className="flex items-start gap-2.5 rounded-lg border border-ambar-light/30 bg-ambar-light/5 px-4 py-3 text-xs leading-relaxed text-body">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-ambar-light" />
      <p>
        Es información general, no una indicación para vos. Antes de empezar a tomar un suplemento, consultalo con un
        profesional.
      </p>
    </aside>
  );
}
