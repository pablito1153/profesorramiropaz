"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { HojaActividad } from "./HojaActividad";

/**
 * "+ Registrar actividad": abre la hoja para cargar una actividad extra.
 * `principal` es el botón lleno de la tarjeta "Esta semana" de Historial;
 * `discreto`, el atajo de la pantalla de Entrenamiento.
 */
export function BotonRegistrarActividad({ hoyISO, variante }: { hoyISO: string; variante: "principal" | "discreto" }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={
          variante === "principal"
            ? "flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ambar-light font-extrabold text-night shadow-[0_10px_28px_-12px_rgb(245_185_66_/_70%)] transition-transform hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ambar-light focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            : "flex items-center gap-1.5 rounded-full border border-surface-high px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-ambar-light hover:text-ambar-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ambar-light"
        }
      >
        <Plus className={variante === "principal" ? "h-5 w-5" : "h-3.5 w-3.5"} />
        {variante === "principal" ? "Registrar actividad" : "Registrar actividad extra"}
      </button>
      <HojaActividad abierto={abierto} onCerrar={() => setAbierto(false)} hoyISO={hoyISO} actividad={null} />
    </>
  );
}
