/**
 * Alumnos de control (migración 20261209120000_alumnos_control.sql): alumnos
 * que el profe carga solo para llevar el registro, sin acceso a la app.
 *
 * Su cuenta de Auth necesita un correo (alumnos.email es NOT NULL y único), así
 * que lleva uno de relleno: único por alumno y de un dominio `.invalid`, que
 * por norma (RFC 2606) nunca existe, así que ningún mail puede llegar a destino.
 * Nunca se muestra: el panel recibe el email vacío para estos alumnos.
 */
export const DOMINIO_CORREO_CONTROL = "alumnos-control.invalid";

/** Duración del bloqueo de la cuenta de Auth: en la práctica, para siempre (~100 años). */
export const BLOQUEO_CUENTA_CONTROL = "876000h";

/** El correo de relleno para un alumno de control; `idUnico` lo hace irrepetible. */
export function correoDeControl(idUnico: string): string {
  return `control-${idUnico.toLowerCase()}@${DOMINIO_CORREO_CONTROL}`;
}

/** Si el correo es de relleno de un alumno de control (o del dominio reservado). */
export function esCorreoDeControl(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${DOMINIO_CORREO_CONTROL}`);
}
