"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { PresentacionNovedades, type FinNovedades } from "./PresentacionNovedades";

/**
 * "Ver las novedades" del Perfil: abre a mano la presentación vigente aunque
 * ya se haya visto. No registra nada (la apertura automática y su "visto"
 * viven en `NavEntrenamientos`); sólo cierra, o lleva al inicio con
 * "Explorar la nueva app", igual que la primera vez.
 */
export function BotonNovedades() {
  const [abierto, setAbierto] = useState(false);
  const router = useRouter();

  function terminar(fin: FinNovedades) {
    setAbierto(false);
    if (fin === "explorar") router.push("/");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="flex w-fit items-center gap-2 rounded-full border border-surface-high px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:border-blue-light hover:text-blue-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
      >
        <Sparkles className="h-4 w-4 text-blue-light" />
        Ver las novedades
      </button>
      <PresentacionNovedades abierto={abierto} onTerminar={terminar} />
    </>
  );
}
