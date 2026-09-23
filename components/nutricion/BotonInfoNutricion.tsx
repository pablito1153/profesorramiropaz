"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { ModalDisclaimerNutricion } from "@/components/nutricion/ModalDisclaimerNutricion";

/** Botón "i" que abre el aviso de Nutrición en un modal, en vez de mostrarlo fijo en la página. */
export function BotonInfoNutricion({ className = "" }: { className?: string }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label="Información sobre esta sección"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface text-muted transition-[color,transform] hover:text-verde-light active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-light ${className}`}
      >
        <Info className="h-4 w-4" />
      </button>
      <ModalDisclaimerNutricion abierto={abierto} onCerrar={() => setAbierto(false)} />
    </>
  );
}
