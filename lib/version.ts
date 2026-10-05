/**
 * Versión de la app que ven los alumnos (pie de página y Perfil).
 *
 * Esquema acordado con el profe:
 * - Una actualización grande sube el número mayor: 2.0 (Nutrición), después 3.0…
 * - Cada cambio que se sube después suma de a uno en dos cifras: 2.01, 2.02… 2.10…
 *
 * Una versión mayor nueva trae su presentación de Novedades (lib/novedades.ts):
 * `VERSION_NOVEDADES` tiene que ser la mayor de esta (lo controla el test).
 * Las chicas (2.01, 2.02) no la vuelven a mostrar.
 */
export const VERSION_APP = "2.16";

/** "2.07" → "2.0", "3.0" → "3.0". */
export function versionMayor(version: string): string {
  const [mayor] = version.split(".");
  return `${mayor}.0`;
}
