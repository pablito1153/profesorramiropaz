import "server-only";
import { randomInt } from "crypto";

const DIGITOS = "23456789";
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
const SIN_AMBIGUOS = `${DIGITOS}${LETRAS}`;

export const LONGITUD_MINIMA_PASSWORD = 8;

function caracterAleatorio(caracteres: string): string {
  return caracteres[randomInt(caracteres.length)];
}

export function obtenerErrorPassword(password: string): string | null {
  if (password.length < LONGITUD_MINIMA_PASSWORD) {
    return `La contraseña tiene que tener al menos ${LONGITUD_MINIMA_PASSWORD} caracteres.`;
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "La contraseña tiene que incluir al menos una letra y un número.";
  }
  return null;
}

/** Contraseña temporal legible con letras y números, sin caracteres fáciles de confundir. */
export function generarPassword(longitud = 10): string {
  if (!Number.isInteger(longitud) || longitud < LONGITUD_MINIMA_PASSWORD) {
    throw new RangeError(`La contraseña debe tener al menos ${LONGITUD_MINIMA_PASSWORD} caracteres.`);
  }

  const caracteres = [caracterAleatorio(LETRAS), caracterAleatorio(DIGITOS)];
  while (caracteres.length < longitud) caracteres.push(caracterAleatorio(SIN_AMBIGUOS));

  // Evita que la posición de la letra y el número obligatorios sea predecible.
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }

  return caracteres.join("");
}
