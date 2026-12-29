import { normalizarCelular } from "./celular";

/** Datos de un paciente de antropometría tal como se guardan. Mail y DNI opcionales: nunca "" (hay índice único sobre dni). */
export type DatosPaciente = { nombre: string; telefono: string; email: string | null; dni: string | null };

export const ERROR_CELULAR = "Revisá el celular: 10 números con la característica, sin 0 ni 15.";
const ERROR_MONTO = "El monto tiene que ser un número entero mayor a 0.";
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function esMail(email: string): boolean {
  return MAIL_RE.test(email) && email.length <= 200;
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

export function validarDatosPaciente(
  entrada: Record<string, unknown>,
): { ok: true; datos: DatosPaciente } | { ok: false; error: string } {
  const nombre = texto(entrada.nombre).replace(/\s+/g, " ");
  if (nombre.length < 2 || nombre.length > 120) return { ok: false, error: "Escribí el nombre del paciente." };

  const telefono = normalizarCelular(texto(entrada.telefono));
  if (!telefono) return { ok: false, error: ERROR_CELULAR };

  const email = texto(entrada.email).toLowerCase();
  if (email && !esMail(email)) {
    return { ok: false, error: "Revisá el mail (o dejalo vacío)." };
  }

  const dni = texto(entrada.dni).replace(/\D/g, "");
  if (dni && (dni.length < 7 || dni.length > 9)) return { ok: false, error: "Revisá el DNI (o dejalo vacío)." };

  return { ok: true, datos: { nombre, telefono, email: email || null, dni: dni || null } };
}

/** Monto de un cobro: entero en pesos, se aceptan puntos de miles ("40.000"). */
export function validarMontoCobro(entrada: string): { ok: true; monto: number } | { ok: false; error: string } {
  const limpio = entrada.trim().replace(/\./g, "");
  const monto = Number(limpio);
  if (!limpio || !/^\d+$/.test(limpio) || !Number.isSafeInteger(monto) || monto <= 0) {
    return { ok: false, error: ERROR_MONTO };
  }
  return { ok: true, monto };
}
