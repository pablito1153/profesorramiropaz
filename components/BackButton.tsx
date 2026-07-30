"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/**
 * Ruta -> paso anterior. "/entrenamientos", "/antropometria" y "/admin" son
 * raíces de sus propias verticales, completamente separadas entre sí (ver
 * app/page.tsx), y no tienen padre, así que no se muestra nada ahí.
 */
const PASO_ANTERIOR: Record<string, string> = {
  "/turnos": "/antropometria",
  "/turnos/mi-turno": "/antropometria",
  "/admin/turnos": "/admin",
  "/admin/entrenamientos": "/admin",
  "/admin/entrenamientos/ejercicios": "/admin/entrenamientos",
  "/admin/entrenamientos/alumnos": "/admin/entrenamientos",
  "/admin/entrenamientos/admins": "/admin/entrenamientos",
  "/admin/entrenamientos/plantillas": "/admin/entrenamientos",
  "/admin/estadisticas": "/admin",
  "/entrenamientos/historial": "/entrenamientos",
};

/**
 * Botón de "volver atrás" único y consistente, en vez de repetirse como link
 * chico en cada header: así es fácil de encontrar en cualquier pantalla sin
 * duplicar la lógica de a qué paso vuelve cada ruta.
 *
 * Va arriba del footer pero fuera de él (ver layout.tsx): es navegación, no
 * pie de página.
 *
 * Lleva el mismo fondo y borde que el footer a propósito: los dos forman la
 * banda que cierra la página. Si esta franja quedara transparente, entre el
 * borde de abajo del navegador lateral del panel —que no puede pasar de su
 * contenedor— y el footer se vería el fondo de puntos, y el navegador
 * parecería cortarse.
 *
 * El padding y el `mt-auto` van acá adentro y no en el layout para que las
 * rutas sin paso anterior no dejen una franja vacía arriba del footer.
 */
export function BackButton() {
  const pathname = usePathname();
  const anterior =
    PASO_ANTERIOR[pathname] ??
    (pathname.startsWith("/admin/entrenamientos/alumnos/") ? "/admin/entrenamientos/alumnos" : undefined);
  if (!anterior) return null;

  return (
    <div className="mt-auto flex justify-center border-t border-surface-high bg-surface/60 px-4 py-6">
      <Link
        href={anterior}
        className="flex items-center gap-2 rounded-lg border border-surface-high px-5 py-2.5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver atrás
      </Link>
    </div>
  );
}
