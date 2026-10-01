/**
 * Mensajes de los alumnos al profe (sugerencias de mejora y avisos de que algo
 * no funciona). Sin `server-only`: lo usan el formulario del Perfil, la acción
 * del servidor y la bandeja del admin, y es lógica pura.
 */

/** Mismo tope que el `check` de `app_comentarios.mensaje`: si se cambia uno hay que cambiar el otro. */
export const LARGO_MAXIMO_MENSAJE = 1000;
export const LARGO_MAXIMO_PANTALLA = 200;
export const LARGO_MAXIMO_DISPOSITIVO = 300;

/** Mismo número que el `interval '15 seconds'` del trigger `app_comentarios_limitar_ritmo`: si se cambia uno hay que cambiar el otro. */
export const SEGUNDOS_ENTRE_MENSAJES = 15;

export const RUTA_PERFIL = "/entrenamientos/perfil";

export const TIPOS_MENSAJE = ["sugerencia", "bug"] as const;
export type TipoMensaje = (typeof TIPOS_MENSAJE)[number];

export const ESTADOS_MENSAJE = ["nuevo", "leido", "aprobado", "resuelto", "descartado"] as const;
export type EstadoMensaje = (typeof ESTADOS_MENSAJE)[number];

/**
 * Qué estados puede tener cada tipo: una sugerencia se aprueba (se va a hacer)
 * y un bug se resuelve (ya se arregló). Es la misma regla que el `check` de la
 * tabla; acá sirve para armar los botones y para validar antes de ir a la base.
 */
export const ESTADOS_POR_TIPO: Record<TipoMensaje, readonly EstadoMensaje[]> = {
  sugerencia: ["nuevo", "leido", "aprobado", "descartado"],
  bug: ["nuevo", "leido", "resuelto", "descartado"],
};

export const ETIQUETA_TIPO: Record<TipoMensaje, string> = {
  sugerencia: "Sugerencia",
  bug: "Algo no funciona",
};

export const ETIQUETA_ESTADO: Record<EstadoMensaje, string> = {
  nuevo: "Nuevo",
  leido: "Leído",
  aprobado: "Aprobado",
  resuelto: "Resuelto",
  descartado: "Descartado",
};

export function esTipoMensaje(valor: unknown): valor is TipoMensaje {
  return typeof valor === "string" && (TIPOS_MENSAJE as readonly string[]).includes(valor);
}

export function esEstadoMensaje(valor: unknown): valor is EstadoMensaje {
  return typeof valor === "string" && (ESTADOS_MENSAJE as readonly string[]).includes(valor);
}

export function esEstadoValido(tipo: TipoMensaje, estado: EstadoMensaje): boolean {
  return ESTADOS_POR_TIPO[tipo].includes(estado);
}

/** Largo en caracteres reales (un emoji cuenta uno), que es como cuenta la base con `char_length`. */
function largo(texto: string): number {
  return Array.from(texto).length;
}

export type MensajeValidado = { ok: true; tipo: TipoMensaje; mensaje: string } | { ok: false; error: string };

/**
 * Limpia y valida lo que escribe el alumno. A diferencia de un campo de una
 * línea, conserva los saltos de línea del medio (es un texto largo). Se usa en
 * el formulario (para habilitar "Enviar") y otra vez en la acción del servidor,
 * que es la que manda: el cliente nunca es la única validación.
 */
export function validarMensaje(tipo: unknown, texto: unknown): MensajeValidado {
  if (!esTipoMensaje(tipo)) {
    return { ok: false, error: "Elegí si es una sugerencia o algo que no funciona." };
  }
  if (typeof texto !== "string") return { ok: false, error: "Escribí tu mensaje." };

  const mensaje = texto.replace(/\r\n?/g, "\n").trim();
  if (mensaje.length === 0) return { ok: false, error: "Escribí tu mensaje." };
  if (largo(mensaje) > LARGO_MAXIMO_MENSAJE) {
    return { ok: false, error: `Usá hasta ${LARGO_MAXIMO_MENSAJE} caracteres.` };
  }
  return { ok: true, tipo, mensaje };
}

/**
 * Qué decirle al alumno mientras escribe: nada si el campo está vacío (no se lo
 * regaña antes de empezar) o si el texto es válido, y el error si se pasó. Existe
 * porque el `maxLength` del textarea cuenta unidades UTF-16 y corta un emoji de
 * dos unidades al medio del límite: el campo no pone tope y avisa, y el tope
 * real (en caracteres) lo marca `validarMensaje`.
 */
export function errorAlEscribir(tipo: unknown, texto: string): string | null {
  if (texto.trim().length === 0) return null;
  const validado = validarMensaje(tipo, texto);
  return validado.ok ? null : validado.error;
}

/**
 * Corre una acción del servidor y, si lanza (sin señal en el gimnasio, un
 * deploy en curso), devuelve un error en vez de dejar que la excepción de la
 * transición llegue al error boundary y se lleve la pantalla — y lo escrito.
 */
export async function atrapar<T extends { ok: boolean }>(
  accion: () => Promise<T>,
  error: string,
): Promise<T | { ok: false; error: string }> {
  try {
    return await accion();
  } catch {
    return { ok: false, error };
  }
}

/** Limpia un texto de contexto (pantalla, dispositivo) y lo corta al máximo sin partir un emoji; null si queda vacío. */
export function recortarTexto(valor: unknown, max: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  if (limpio.length === 0) return null;
  return Array.from(limpio).slice(0, max).join("").trim() || null;
}

/**
 * La pantalla desde la que el alumno abrió el formulario llega por la URL
 * (`?desde=`), o sea que cualquiera puede escribirla a mano: solo se acepta una
 * ruta propia de la app, nunca otro sitio ni un esquema raro.
 */
export function normalizarPantalla(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const ruta = valor.trim();
  if (!ruta.startsWith("/") || ruta.startsWith("//") || ruta.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(ruta)) return null;
  return recortarTexto(ruta, LARGO_MAXIMO_PANTALLA);
}

const SIN_LINK_REPORTAR = ["/admin", "/login"];

/** El link "Reportar un problema" del pie no tiene sentido en el panel del profe ni en el login. */
export function mostrarLinkReportar(pathname: string): boolean {
  return !SIN_LINK_REPORTAR.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

/** Destino del link del pie: la sección de ayuda del Perfil, recordando de qué pantalla viene el alumno. */
export function hrefReportar(pathname: string): string {
  if (pathname === RUTA_PERFIL || pathname.startsWith(`${RUTA_PERFIL}/`)) return `${RUTA_PERFIL}#ayuda`;
  return `${RUTA_PERFIL}?desde=${encodeURIComponent(pathname)}#ayuda`;
}
