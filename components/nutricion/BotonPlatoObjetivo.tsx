"use client";

import { useState } from "react";
import { ChartPie } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { PlatoObjetivo } from "@/components/nutricion/PlatoObjetivo";
import type { OpcionPlato } from "@/lib/plato-objetivo";

export type ObjetivoConPlato = { slug: string; nombre: string; opciones: OpcionPlato[] };

/** Se recuerda el último objetivo elegido, así la próxima vez abre en el del alumno. */
const CLAVE_OBJETIVO = "mis-comidas:plato-objetivo";

function leerObjetivoGuardado(): string | null {
  try {
    return window.localStorage.getItem(CLAVE_OBJETIVO);
  } catch {
    return null;
  }
}

function guardarObjetivo(slug: string) {
  try {
    window.localStorage.setItem(CLAVE_OBJETIVO, slug);
  } catch {
    // Sin almacenamiento (ventana privada, bloqueado): la próxima vez arranca en el primero.
  }
}

/**
 * Botón redondo, par del de la "i" (`BotonInfoNutricion`), que abre en una
 * hoja cómo armar el plato según el objetivo. Es el mismo plato de la página
 * de cada objetivo (`PlatoObjetivo`), con un selector arriba para pasar de
 * uno a otro sin salir de Mis comidas.
 */
export function BotonPlatoObjetivo({
  objetivos,
  className = "",
}: {
  objetivos: ObjetivoConPlato[];
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [slugElegido, setSlugElegido] = useState<string | null>(null);

  if (objetivos.length === 0) return null;

  const elegido = objetivos.find((o) => o.slug === slugElegido) ?? objetivos[0];

  function abrir() {
    // Se lee recién al abrir: en el servidor no hay localStorage y así el primer render coincide.
    if (slugElegido === null) setSlugElegido(leerObjetivoGuardado());
    setAbierto(true);
  }

  function elegir(slug: string) {
    setSlugElegido(slug);
    guardarObjetivo(slug);
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        aria-label="Cómo armar el plato"
        title="Cómo armar el plato"
        // Verde de la sección (no gris como la "i") para que se note que hay algo para abrir.
        // Desde lg hay lugar al lado del título y suma el texto; en mobile queda redondo.
        className={`flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full border border-verde-light/50 bg-verde/30 text-verde-light shadow-[0_0_16px_-6px_var(--color-verde-light)] transition-[color,background-color,transform] hover:bg-verde/50 hover:text-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light lg:w-auto lg:px-3.5 ${className}`}
      >
        <ChartPie className="h-4 w-4" />
        <span className="hidden text-xs font-bold lg:inline">Armá tu plato</span>
      </button>

      <HojaInferior abierto={abierto} etiqueta="Cómo armar el plato" onCerrar={() => setAbierto(false)}>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1 px-10 text-center">
            <h2 className="font-display text-3xl uppercase leading-none text-ink">Cómo armar el plato</h2>
            <p className="text-sm text-body">
              {elegido.opciones.length > 1
                ? "Dos formas de repartir el plato en las comidas principales. Podés elegir la que prefieras."
                : "Una guía para repartir el plato en las comidas principales."}
            </p>
          </div>

          <div
            role="group"
            aria-label="Objetivo"
            className="grid gap-1 rounded-lg bg-surface p-1"
            style={{ gridTemplateColumns: `repeat(${objetivos.length}, minmax(0, 1fr))` }}
          >
            {objetivos.map((objetivo) => (
              <button
                key={objetivo.slug}
                type="button"
                aria-pressed={objetivo.slug === elegido.slug}
                onClick={() => elegir(objetivo.slug)}
                className={`rounded-md px-2 py-2 text-xs font-bold leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
                  objetivo.slug === elegido.slug ? "bg-verde text-ink" : "text-muted hover:text-ink"
                }`}
              >
                {objetivo.nombre}
              </button>
            ))}
          </div>

          {/* La key reinicia la opción y la porción elegidas al cambiar de objetivo. */}
          <PlatoObjetivo key={elegido.slug} opciones={elegido.opciones} objetivo={elegido.slug} enHoja />
        </div>
      </HojaInferior>
    </>
  );
}
