import { getAdminActual } from "@/lib/admin-auth";
import { BackButton } from "@/components/BackButton";
import { NavegacionAdmin } from "@/components/admin/NavegacionAdmin";

/**
 * Shell del panel: navegador fijo a la izquierda y el contenido ocupando todo
 * el ancho restante. Cada página sigue chequeando `getAdminActual()` por su
 * cuenta (las Server Actions son endpoints propios); acá el chequeo es sólo
 * para no dibujarle el navegador a quien no está logueado.
 */
export default async function LayoutEntrenamientos({ children }: { children: React.ReactNode }) {
  const admin = await getAdminActual();
  if (!admin) {
    return (
      <>
        {children}
        <BackButton conNavLateral />
      </>
    );
  }

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      <NavegacionAdmin admin={admin} />
      {/* El botón de volver va acá adentro, al fondo de la columna de
          contenido: así el navegador baja a la par en vez de cortarse arriba
          de él, y el footer del layout raíz cruza abajo de los dos. */}
      <div className="flex min-w-0 flex-1 flex-col">
        {children}
        <BackButton conNavLateral />
      </div>
    </div>
  );
}
