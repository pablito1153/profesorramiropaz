"use client";

import { usePathname } from "next/navigation";

const REALES = {
  inicio: "/",
  entrenar: "/entrenamientos",
  comidas: "/nutricion",
  historial: "/entrenamientos/historial",
  perfil: "/entrenamientos/perfil",
};
const DEMO: typeof REALES = {
  inicio: "/demo",
  entrenar: "/demo/entrenar",
  comidas: "/demo/comidas",
  historial: "/demo/historial",
  perfil: "/demo/perfil",
};

export type SeccionAlumno = keyof typeof REALES;

/** Las cinco secciones del alumno; adentro de /demo, las de la demo (datos inventados, sin cuenta). */
export function useRutasAlumno() {
  const pathname = usePathname();
  const esDemo = pathname === "/demo" || pathname.startsWith("/demo/");
  const rutas = esDemo ? DEMO : REALES;
  const activa: SeccionAlumno | null = pathname.startsWith(rutas.comidas)
    ? "comidas"
    : ((Object.keys(rutas) as SeccionAlumno[]).find((clave) => rutas[clave] === pathname) ?? null);
  return { rutas, activa, esDemo };
}
