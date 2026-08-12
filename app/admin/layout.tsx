import type { Metadata } from "next";

/**
 * Layout sin shell propio: existe sólo para ponerle título a la pestaña a todo
 * `/admin` de una vez (el panel se arma en `admin/entrenamientos/layout.tsx`,
 * que es el que dibuja el navegador lateral). Sin esto habría que repetir el
 * mismo `metadata` en cada página del panel.
 */
export const metadata: Metadata = {
  title: "Admin",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
