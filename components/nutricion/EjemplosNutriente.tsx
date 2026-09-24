import type { Nutriente } from "@/lib/nutrientes";
import { ESTILO_NUTRIENTE } from "@/components/nutricion/estilosNutrientes";

/** Ejemplos de alimentos de un nutriente como chips, agrupados si el nutriente los separa (ej. frutas / verduras). */
export function EjemplosNutriente({ nutriente }: { nutriente: Nutriente }) {
  const { chip } = ESTILO_NUTRIENTE[nutriente.id];

  return (
    <div className="flex flex-col gap-2.5">
      {nutriente.ejemplos.map((grupo) => (
        <div key={grupo.titulo ?? "ejemplos"} className="flex flex-col gap-1.5">
          <p className="text-[0.6875rem] font-bold uppercase tracking-wide text-muted">
            {grupo.titulo ?? "Ejemplos"}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {grupo.items.map((item) => (
              <li key={item} className={`rounded-full border px-2.5 py-1 text-xs font-semibold text-ink ${chip}`}>
                {item}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
