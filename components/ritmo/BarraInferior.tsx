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
                className={`flex flex-col items-center gap-1 rounded-md pb-1 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-blue-light ${
                  esActiva ? "text-ink" : "text-muted"
                }`}
              >
                <span aria-hidden="true" className={`-mt-2.5 mb-1 h-1 w-8 -skew-x-[20deg] rounded-[1px] ${esActiva ? "bg-blue-light" : ""}`} />
                <Icono className="h-6 w-6" strokeWidth={esActiva ? 2.4 : 1.8} />
                {etiqueta}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
