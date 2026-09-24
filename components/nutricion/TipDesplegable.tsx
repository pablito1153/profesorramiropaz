"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { TextoTip } from "@/components/nutricion/TextoTip";

/**
 * Un tip suelto: título siempre visible, contenido detrás de un click. Lo usan
 * la card de Contenido (`TipsNutricion`) y la página de Suplementación
 * (`ListaTipsSuplementacion`).
 */
export function TipDesplegable({
  titulo,
  contenido,
  ficha = false,
}: {
  titulo: string;
  contenido: string;
  /** Ver `ficha` en `TextoTip`. */
  ficha?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  return (
    <section className="rounded-lg bg-surface-high px-4 py-3">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="flex w-full items-center justify-between gap-3 rounded-sm text-left text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span>{titulo}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <TextoTip texto={contenido} ficha={ficha} className="pt-2" />
        </div>
      )}
    </section>
  );
}
