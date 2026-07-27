import { getAlumnoActual } from "@/lib/alumnos";
import { NavEntrenamientos } from "./NavEntrenamientos";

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

  if (!alumno || !alumno.activo) return <>{children}</>;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1">
      <NavEntrenamientos />
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
