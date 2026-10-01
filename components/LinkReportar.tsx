"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { hrefReportar, mostrarLinkReportar } from "@/lib/mensajes-alumnos";

/**
 * "Reportar un problema" del pie de página: lleva a la sección de ayuda del
 * Perfil, recordando desde qué pantalla venía el alumno. Se decide con la ruta
 * y no con la sesión porque el layout raíz no la conoce, y volverlo async
 * sumaría una consulta a Supabase en cada página. No se muestra en el panel
 * del profe ni en el login.
 */
export function LinkReportar() {
  const pathname = usePathname();
  if (!mostrarLinkReportar(pathname)) return null;

  return (
    <Link
      prefetch={false}
      href={hrefReportar(pathname)}
      className="underline underline-offset-2 transition-colors hover:text-blue-light"
    >
      Reportar un problema
    </Link>
  );
}
