import type { Metadata } from "next";
import { MotionProvider } from "@/components/MotionProvider";

/**
 * Sólo para el título de la pestaña: `turnos/page.tsx` es un componente de
 * cliente y ahí no se puede exportar `metadata`, así que va en un layout.
 * Alcanza también a `turnos/mi-turno`.
 */
export const metadata: Metadata = {
  title: "Turnos",
};

export default function TurnosLayout({ children }: { children: React.ReactNode }) {
  return <MotionProvider>{children}</MotionProvider>;
}
