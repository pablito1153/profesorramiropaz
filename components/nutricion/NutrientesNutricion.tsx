"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { INTRO_NUTRIENTES, NUTRIENTES, type IdNutriente, type Nutriente } from "@/lib/nutrientes";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { EjemplosNutriente } from "@/components/nutricion/EjemplosNutriente";
import { ESTILO_NUTRIENTE } from "@/components/nutricion/estilosNutrientes";

function FilaNutriente({
  nutriente,
  abierto,
  onAlternar,
}: {
  nutriente: Nutriente;
  abierto: boolean;
  onAlternar: () => void;
}) {
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);
  const { icono: Icono, circulo } = ESTILO_NUTRIENTE[nutriente.id];

  return (
    <li className="border-b border-surface-high last:border-b-0">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={onAlternar}
        className="flex w-full items-center gap-3 rounded-lg py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${circulo}`}>
          <Icono className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-ink">{nutriente.nombre}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <div className="flex flex-col gap-3 pb-3.5 pl-12">
            <p className="text-sm leading-relaxed text-body">{nutriente.descripcion}</p>
            <EjemplosNutriente nutriente={nutriente} />
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * "Conocé los nutrientes" de la pestaña Contenido: misma tarjeta plegable que
 * "Tips generales", con una fila por nutriente y sus alimentos de ejemplo. Una
 * sola fila abierta a la vez, como los tips.
 */
export function NutrientesNutricion() {
  const [abierto, setAbierto] = useState(false);
  const [abiertoId, setAbiertoId] = useState<IdNutriente | null>(null);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  return (
    <section className="border-t border-surface-high">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="group relative flex w-full cursor-pointer items-center gap-4 rounded-lg py-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-display text-3xl uppercase leading-none text-ink">
            Conocé los nutrientes
          </span>
          <span className="mt-1.5 block text-sm text-muted">
            {NUTRIENTES.length} nutrientes · qué aporta cada uno
          </span>
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high/80 text-muted transition-colors group-hover:text-verde-light">
          <ChevronDown className={`h-5 w-5 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
        </span>
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="relative overflow-hidden">
          <div className="flex flex-col gap-4 pb-5">
            <p className="text-sm leading-relaxed text-body">{INTRO_NUTRIENTES}</p>
            <ul className="flex flex-col">
              {NUTRIENTES.map((n) => (
                <FilaNutriente
                  key={n.id}
                  nutriente={n}
                  abierto={abiertoId === n.id}
                  onAlternar={() => setAbiertoId((actual) => (actual === n.id ? null : n.id))}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
