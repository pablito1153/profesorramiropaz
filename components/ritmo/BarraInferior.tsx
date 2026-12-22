"use client";

import Link from "next/link";
import { CalendarDays, Dumbbell, House, UserRound, Utensils } from "lucide-react";
import { useRutasAlumno, type SeccionAlumno } from "./rutas";

const PESTANAS: { clave: SeccionAlumno; etiqueta: string; icono: typeof House }[] = [
  { clave: "inicio", etiqueta: "Inicio", icono: House },
  { clave: "entrenar", etiqueta: "Entrenar", icono: Dumbbell },
  { clave: "comidas", etiqueta: "Comidas", icono: Utensils },
  { clave: "historial", etiqueta: "Historial", icono: CalendarDays },
  { clave: "perfil", etiqueta: "Perfil", icono: UserRound },
];

/** Las cinco secciones del alumno, fijas abajo en el celular (en compu está la barra lateral). */
export function BarraInferior() {
  const { rutas, activa } = useRutasAlumno();
  return (
    <nav
      aria-label="Secciones principales del alumno"
      data-barra-alumno
      data-fuera-de-serie
      className="fixed inset-x-0 bottom-0 z-50 border-t border-surface-high bg-surface pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 px-1 pt-2.5">
        {PESTANAS.map(({ clave, etiqueta, icono: Icono }) => {
          const esActiva = clave === activa;
          return (
            <li key={clave}>
              <Link
                href={rutas[clave]}
                aria-current={esActiva ? "page" : undefined}
                className={`flex flex-col items-center gap-1 rounded-md pb-1 text-[0.6875rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-blue-light ${
                  esActiva ? "text-ink" : "text-muted"
                }`}
              >
                <span className={`flex h-8 w-12 items-center justify-center ${esActiva ? "corte" : ""}`}>
                  <Icono className="h-5 w-5" />
                </span>
                {etiqueta}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
