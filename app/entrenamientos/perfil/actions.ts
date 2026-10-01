"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { VERSION_APP } from "@/lib/version";
import {
  LARGO_MAXIMO_DISPOSITIVO,
  SEGUNDOS_ENTRE_MENSAJES,
  normalizarPantalla,
  recortarTexto,
  validarMensaje,
} from "@/lib/mensajes-alumnos";

export type EnviarMensajeState = { ok: true } | { ok: false; error: string };

/**
 * Manda al profe una sugerencia o el aviso de que algo no funciona.
 *
 * `alumno_id` sale de la sesión, nunca del cliente. El texto se vuelve a
 * validar acá (lo que valida el formulario es sólo comodidad) y los `check` de
 * la tabla son la última barrera. El límite de un mensaje cada 15 segundos lo
 * impone un trigger en la base: acá sólo se traduce su error. Inserta sin
 * `.select()` porque el alumno no tiene policy de lectura sobre la tabla.
 */
export async function enviarMensajeAction(
  tipo: string,
  mensaje: string,
  pantalla: string,
): Promise<EnviarMensajeState> {
  const validado = validarMensaje(tipo, mensaje);
  if (!validado.ok) return validado;

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "El login todavía no está configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesión expirada. Volvé a iniciar sesión." };

  const dispositivo = (await headers()).get("user-agent");

  const { error } = await supabase.from("app_comentarios").insert({
    alumno_id: user.id,
    tipo: validado.tipo,
    mensaje: validado.mensaje,
    version_app: VERSION_APP,
    pantalla: normalizarPantalla(pantalla),
    dispositivo: recortarTexto(dispositivo, LARGO_MAXIMO_DISPOSITIVO),
  });

  if (error) {
    if (error.message.includes("ritmo_limitado")) {
      return {
        ok: false,
        error: `Podés enviar un mensaje cada ${SEGUNDOS_ENTRE_MENSAJES} segundos. Probá de nuevo en un momento.`,
      };
    }
    console.error("[mensajes-alumnos] enviar:", error.message);
    return { ok: false, error: "No se pudo enviar. Probá de nuevo." };
  }

  return { ok: true };
}
