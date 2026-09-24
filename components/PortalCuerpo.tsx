"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const suscribirNada = () => () => {};

/**
 * Renderiza a `children` directo en `document.body`. Hace falta para todo lo
 * que sea `position: fixed` (modales, toasts) y viva adentro de un contenedor
 * con `transform` — por ejemplo el día de entrenamiento, que se anima al
 * cambiar de día: un ancestro con transform pasa a ser la referencia del
 * `fixed`, y el modal se dibuja desplazado adentro de ese contenedor en vez de
 * ocupar la pantalla.
 *
 * En el servidor (y en el primer render del cliente) no dibuja nada: no hay
 * `document`. `useSyncExternalStore` da `false` en el servidor y `true` en el
 * cliente sin un efecto que cambie estado.
 */
export function PortalCuerpo({ children }: { children: React.ReactNode }) {
  const enCliente = useSyncExternalStore(
    suscribirNada,
    () => true,
    () => false,
  );
  return enCliente ? createPortal(children, document.body) : null;
}
