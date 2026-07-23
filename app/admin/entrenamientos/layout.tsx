import { getAdminActual } from "@/lib/admin-auth";
import { NavegacionAdmin } from "@/components/admin/NavegacionAdmin";

/**
 * Shell del panel: navegador fijo a la izquierda y el contenido ocupando todo
 * el ancho restante. Cada página sigue chequeando `getAdminActual()` por su
 * cuenta (las Server Actions son endpoints propios); acá el chequeo es sólo
 * para no dibujarle el navegador a quien no está logueado.
 */
export default async function LayoutEntrenamientos({ children }: { children: React.ReactNode }) {
  const admin = await getAdminActual();
  if (!admin) return <>{children}</>;

  return (
    <div className="flex w-full flex-1 flex-col lg:flex-row">
      <NavegacionAdmin admin={admin} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
