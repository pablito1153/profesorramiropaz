/**
 * Un server action que falla por red NO devuelve un estado: la promesa se
 * rechaza, y dentro de `useActionState` ese rechazo sube al error boundary y
 * desmonta el editor con todo lo que tenía. Este envoltorio lo convierte en un
 * estado normal `{ ok: false }` para que el editor siga en pantalla.
 */
export type FalloDeGuardado = {
  ok: false;
  error: string;
  /** No se pudo llegar al servidor (sin internet o red caída). */
  sinRed: boolean;
  /** Se perdió la conexión con el pedido ya enviado: puede haberse guardado igual. */
  incierto: boolean;
};

export const MENSAJE_SIN_RED = "No hay conexión con el servidor, así que no se pudo guardar.";
export const MENSAJE_FALLO = "No se pudo guardar por un error inesperado.";

export function conProteccionDeRed<S>(accion: (previo: S, datos: FormData) => Promise<S>) {
  return async (previo: S | FalloDeGuardado, datos: FormData): Promise<S | FalloDeGuardado> => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { ok: false, error: MENSAJE_SIN_RED, sinRed: true, incierto: false };
    }
    try {
      return await accion(previo as S, datos);
    } catch (e) {
      // fetch falla con TypeError cuando no hay red; otra cosa es un error del servidor.
      const red = e instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false);
      return { ok: false, error: red ? MENSAJE_SIN_RED : MENSAJE_FALLO, sinRed: red, incierto: red };
    }
  };
}
