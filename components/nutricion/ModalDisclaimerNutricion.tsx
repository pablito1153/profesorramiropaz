"use client";

import { Info } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";

export function ModalDisclaimerNutricion({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  return (
    <HojaInferior abierto={abierto} etiqueta="Sobre las recetas y recomendaciones" onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 pr-10">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface text-verde-light">
            <Info className="h-4 w-4" />
          </span>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
            Sobre esta sección
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-body">
          Las recetas y recomendaciones de esta sección son orientativas y tienen como objetivo brindar ideas para
          organizar la alimentación diaria. No reemplazan el asesoramiento personalizado de un profesional de la
          nutrición.
        </p>
      </div>
    </HojaInferior>
  );
}
