/** Tope de una sesión: 24 h. Más que eso es un cronómetro que se quedó corriendo. */
export const DURACION_SESION_MAX = 86400;

/** Segundos enteros desde `inicioMs`. Nunca negativo, por si el reloj del dispositivo retrocede. */
export function segundosTranscurridos(inicioMs: number, ahoraMs: number): number {
  return Math.max(0, Math.floor((ahoraMs - inicioMs) / 1000));
}

/** `m:ss` hasta la hora, `h:mm:ss` desde ahí. */
export function formatearDuracion(segundos: number): string {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = String(segundos % 60).padStart(2, "0");
  if (horas === 0) return `${minutos}:${resto}`;
  return `${horas}:${String(minutos).padStart(2, "0")}:${resto}`;
}

/**
 * Lo que manda el formulario como duración. Un dato faltante o inválido es
 * `null` y no un error: la sesión se guarda igual, sólo que sin duración.
 */
export function parsearDuracionSesion(valor: string | null): number | null {
  if (valor === null || !/^\d+$/.test(valor)) return null;
  const segundos = Number(valor);
  return segundos <= DURACION_SESION_MAX ? segundos : null;
}
