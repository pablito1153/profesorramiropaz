"use client";

import Link from "next/link";
import { BookOpen, CalendarDays } from "lucide-react";
import { useRutasAlumno } from "@/components/ritmo/rutas";

const TABS = [
  { valor: "contenido" as const, sufijo: "", etiqueta: "Contenido", icono: BookOpen },
  { valor: "agenda" as const, sufijo: "/agenda", etiqueta: "Mis comidas", icono: CalendarDays },
];

/**
 * Navegación interna de Nutrición: Contenido (biblioteca de recetas) vs
 * Mis comidas. Vive en cada página (no en el layout) porque cada una ya arma su
 * propio <header>, y el activo se pasa como prop en vez de leerlo de
 * usePathname porque cada página sabe de sobra cuál es sin necesitar el
 * router — evita un mismatch de hidratación entre server y cliente.
 */
export function TabsNutricion({ activo }: { activo: "contenido" | "agenda" }) {
  const { rutas } = useRutasAlumno();
  return (
    <div role="tablist" aria-label="Secciones de Nutrición" className="flex gap-1 rounded-full bg-surface p-1">
      {TABS.map((tab) => {
        const seleccionado = tab.valor === activo;
        return (
          <Link
            key={tab.valor}
            href={`${rutas.comidas}${tab.sufijo}`}
            role="tab"
            aria-selected={seleccionado}
            className={`flex flex-1 items-center justify-center min-h-12 gap-2 rounded-full text-base font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
              seleccionado ? "bg-verde text-ink" : "text-body hover:text-ink"
            }`}
          >
            <tab.icono className="h-5 w-5" />
            {tab.etiqueta}
          </Link>
        );
      })}
    </div>
  );
}
