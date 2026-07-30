/**
 * Reglas de validación de los datos de un cliente de antropometría, en un
 * módulo compartido a propósito: el formulario de /turnos las usa para
 * habilitar el botón, y `reservarTurnoAction` las vuelve a aplicar del lado
 * del servidor. Las del navegador son sólo comodidad — un Server Action es
 * un endpoint HTTP y se puede llamar sin pasar por la UI, así que el
 * servidor no puede confiar en que corrieron.
 */

export type DatosCliente = { nombre: string; email: string; telefono: string; dni: string };

// Topes de largo: sin esto, una llamada directa a la action puede escribir
// campos de megabytes en la base (corre con service role, sin RLS que la frene).
export const MAX_NOMBRE = 80;
export const MAX_EMAIL = 120;

export const NOMBRE_MIN = 3;
export const TELEFONO_RE = /^\d{8,15}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DNI_RE = /^\d{7,8}$/;

export function nombreValido(nombre: string): boolean {
  const limpio = nombre.trim();
  return limpio.length >= NOMBRE_MIN && limpio.length <= MAX_NOMBRE;
}

export function emailValido(email: string): boolean {
  const limpio = email.trim();
  return limpio.length <= MAX_EMAIL && EMAIL_RE.test(limpio);
}

export function telefonoValido(telefono: string): boolean {
  return TELEFONO_RE.test(telefono.trim());
}

export function dniValido(dni: string): boolean {
  return DNI_RE.test(dni.trim());
}

export type ResultadoValidacion =
  | { ok: true; datos: DatosCliente }
  | { ok: false; error: string };

/**
 * Valida y normaliza lo que llega del cliente. Recibe `unknown` porque el
 * argumento de un Server Action puede ser cualquier cosa (no sólo lo que
 * dice el tipo de TypeScript, que se borra en runtime).
 */
export function parsearDatosCliente(datos: unknown): ResultadoValidacion {
  if (typeof datos !== "object" || datos === null) {
    return { ok: false, error: "Faltan tus datos." };
  }

  const d = datos as Record<string, unknown>;
  if (
    typeof d.nombre !== "string" ||
    typeof d.email !== "string" ||
    typeof d.telefono !== "string" ||
    typeof d.dni !== "string"
  ) {
    return { ok: false, error: "Faltan tus datos." };
  }

  const nombre = d.nombre.trim();
  const email = d.email.trim().toLowerCase();
  const telefono = d.telefono.trim();
  const dni = d.dni.trim();

  if (!nombreValido(nombre)) return { ok: false, error: "Revisá tu nombre." };
  if (!emailValido(email)) return { ok: false, error: "Revisá tu email." };
  if (!telefonoValido(telefono)) return { ok: false, error: "Revisá tu teléfono." };
  if (!dniValido(dni)) return { ok: false, error: "Revisá tu DNI." };

  return { ok: true, datos: { nombre, email, telefono, dni } };
}
