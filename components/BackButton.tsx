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
 * Vive en la banda de cierre de la página pero FUERA del <footer> (ver
 * layout.tsx): es navegación, no pie de página. El padding va acá adentro y
 * no en el layout para que las rutas sin paso anterior no dejen un hueco
 * vacío arriba del footer.
 */
export function BackButton() {
  const pathname = usePathname();
  const anterior =
    PASO_ANTERIOR[pathname] ??
    (pathname.startsWith("/admin/entrenamientos/alumnos/") ? "/admin/entrenamientos/alumnos" : undefined);
  if (!anterior) return null;

  return (
    <div className="flex justify-center px-4 pt-6">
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
