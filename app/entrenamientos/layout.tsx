import type { Metadata } from "next";
import { getAlumnoActual } from "@/lib/alumnos";
import { BackButton } from "@/components/BackButton";
import { MarcoAlumno } from "@/components/ritmo/MarcoAlumno";

/** Va en el layout y no en cada página para que lo hereden las subrutas. */
export const metadata: Metadata = {
  title: "Entrenamientos",
};

/**
 * Envuelve todas las rutas bajo /entrenamientos, incluida
 * `actualizar-password` (Next.js aplica el layout a toda la subcarpeta).
 * Ahí igual no se ve el nav: esa página se abre desde un link de email sin
 * sesión todavía (la arma después, del lado del cliente — ver
 * `RecuperarSesion`), así que `getAlumnoActual()` da `null` en el primer
 * render del server y el nav no se monta. Cada página sigue manejando su
 * propio caso de "no logueado" (redirect o pantalla vacía) como antes.
 *
 * Tampoco se monta si el alumno está dado de baja: esa pantalla
 * (`page.tsx`, rama `alumno && !alumno.activo`) es un punto muerto a
 * propósito, y páginas como `cuestionario` no tienen su propio chequeo de
 * `activo` — si el nav se mostrara ahí, "Mis datos" quedaría funcionando
 * para alguien que no debería poder seguir editando su perfil.
 */
export default async function EntrenamientosLayout({ children }: { children: React.ReactNode }) {
  const alumno = await getAlumnoActual();

  if (!alumno || !alumno.activo) {
    return (
      <>
        {children}
        <BackButton conNavLateral />
      </>
    );
  }

  return (
    <MarcoAlumno alumno={alumno} conMensaje>
      {children}
    </MarcoAlumno>
  );
}
