import type { Metadata } from "next";
import { getAdminActual } from "@/lib/admin-auth";
import { obtenerNotificacionesAdmin } from "@/lib/notificaciones-server";
import { BackButton } from "@/components/BackButton";
import { MotionProvider } from "@/components/MotionProvider";
import { NavegacionAdmin } from "@/components/admin/NavegacionAdmin";
import { ProveedorNotificaciones } from "@/components/admin/ProveedorNotificaciones";
import { BotonNotificaciones } from "@/components/admin/BotonNotificaciones";
import { fotoPerfilAdmin } from "@/lib/fotos-perfil-server";

export const metadata: Metadata = {
  title: "Admin",
};

/**
 * Shell de todo el panel: la misma navegación en todas las secciones (antes
 * sólo la tenían Entrenamientos y Nutrición, y Turnos/Finanzas/Estadísticas
 * quedaban sueltas). Cada página sigue chequeando `getAdminActual()` por su
 * cuenta (las Server Actions son endpoints propios); acá el chequeo es sólo
 * para no dibujarle la navegación a quien no está logueado (el login).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdminActual();
  if (!admin) {
    return (
      <>
        {children}
        <BackButton conNavLateral />
      </>
    );
  }

  // Las no leídas para el botón verde; después se mantienen al día solas (Realtime).
  const [notificaciones, fotoUrl] = await Promise.all([
    obtenerNotificacionesAdmin(admin.id),
    fotoPerfilAdmin(admin.id),
  ]);

  return (
    <MotionProvider>
      <ProveedorNotificaciones adminId={admin.id} inicial={notificaciones}>
        <div className="panel-admin flex w-full flex-1 flex-col lg:flex-row">
          <NavegacionAdmin admin={{ ...admin, fotoUrl }} />
          {/* El botón de volver va acá adentro, al fondo de la columna de
              contenido: así el navegador baja a la par en vez de cortarse arriba
              de él, y el footer del layout raíz cruza abajo de los dos. */}
          <div className="flex min-w-0 flex-1 flex-col">
            {children}
            <BackButton conNavLateral />
          </div>
        </div>
        <BotonNotificaciones />
      </ProveedorNotificaciones>
    </MotionProvider>
  );
}
