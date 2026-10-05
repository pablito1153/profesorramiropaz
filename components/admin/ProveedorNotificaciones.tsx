"use client";

import { createContext, useContext } from "react";
import type { EstadoCampana } from "@/lib/notificaciones";
import { useEstadoNotificaciones, type Notificaciones } from "./useNotificaciones";

const ContextoNotificaciones = createContext<Notificaciones | null>(null);

/**
 * Las notificaciones sin leer del admin, compartidas por todo el panel: el
 * botón verde (y su modal) y la página de Comentarios leen y marcan sobre el
 * mismo estado, con una sola suscripción de Realtime. Lo monta
 * `app/admin/layout.tsx` alrededor de todo el panel.
 */
export function ProveedorNotificaciones({
  adminId,
  inicial,
  children,
}: {
  adminId: string;
  inicial: EstadoCampana;
  children: React.ReactNode;
}) {
  const notificaciones = useEstadoNotificaciones(adminId, inicial);
  return <ContextoNotificaciones value={notificaciones}>{children}</ContextoNotificaciones>;
}

export function useNotificaciones(): Notificaciones {
  const notificaciones = useContext(ContextoNotificaciones);
  if (!notificaciones) throw new Error("useNotificaciones va dentro de <ProveedorNotificaciones>.");
  return notificaciones;
}
