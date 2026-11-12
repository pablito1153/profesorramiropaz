/** Dirección pública de la app (la usan el mail de bienvenida y el texto para WhatsApp). */
export const URL_SITIO = "https://ramiropaz.com.ar";

type Acceso = { nombre: string; email: string; password: string };

/**
 * El acceso de un alumno como mensaje listo para pegar en WhatsApp: los
 * asteriscos salen en negrita allá. Sin primera persona ni firma, igual que
 * los mails (lo puede mandar Rami u otro profe).
 */
export function textoAccesoWhatsApp({ nombre, email, password }: Acceso): string {
  const primerNombre = nombre.trim().split(/\s+/)[0] ?? "";
  const saludo = primerNombre ? `¡Hola, ${primerNombre}!` : "¡Hola!";
  return [
    `${saludo} Ya tenés acceso a la app de *Ramiro Paz Entrenamientos*.`,
    "",
    `Entrá en ${URL_SITIO}/login con:`,
    `*Email:* ${email}`,
    `*Clave temporal:* ${password}`,
    "",
    "Después elegí tu propia clave desde *Perfil → Contraseña*. La temporal es sólo para la primera vez.",
  ].join("\n");
}

/** Link que abre WhatsApp con el mensaje escrito, para elegir a quién mandárselo. */
export function linkWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
