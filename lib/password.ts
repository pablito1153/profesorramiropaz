import "server-only";
import { randomInt } from "crypto";

const SIN_AMBIGUOS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";

/** Contraseña temporal legible, sin caracteres fáciles de confundir (0/O, 1/l/I). */
export function generarPassword(longitud = 10): string {
  let out = "";
  for (let i = 0; i < longitud; i++) out += SIN_AMBIGUOS[randomInt(SIN_AMBIGUOS.length)];
  return out;
}
