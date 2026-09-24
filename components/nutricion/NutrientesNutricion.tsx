"use client";

import { useId, useState } from "react";
import { ChevronDown, Layers } from "lucide-react";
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
    <li className="rounded-lg bg-surface-high/70 transition-colors hover:bg-surface-high">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={onAlternar}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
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
          <div className="flex flex-col gap-3 px-3 pb-3.5 pl-[3.75rem]">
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
          <Layers className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Alimentación</span>
          <span className="mt-1 block font-display text-3xl uppercase leading-[0.9] tracking-tight text-ink">
            Conocé los nutrientes
          </span>
          <span className="mt-1.5 block text-xs font-semibold text-muted">
            {NUTRIENTES.length} nutrientes · qué aporta cada uno
          </span>
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high/80 text-muted transition-colors group-hover:text-verde-light">
          <ChevronDown className={`h-5 w-5 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
        </span>
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="relative overflow-hidden">
          <div className="flex flex-col gap-4 px-5 pb-5">
            <p className="text-sm leading-relaxed text-body">{INTRO_NUTRIENTES}</p>
            <ul className="flex flex-col gap-2">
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
