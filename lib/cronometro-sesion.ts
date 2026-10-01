/** Tope de una sesión: 24 h. Más que eso es un cronómetro que se quedó corriendo. */
export const DURACION_SESION_MAX = 86400;

/** Segundos enteros desde `inicioMs`. Nunca negativo, por si el reloj del dispositivo retrocede. */
export function segundosTranscurridos(inicioMs: number, ahoraMs: number): number {
  return Math.max(0, Math.floor((ahoraMs - inicioMs) / 1000));
}

/**
 * El cronómetro de la sesión. Guarda el instante de inicio (no un contador),
 * así sigue bien si se recarga la página o se bloquea el celular. Corriendo,
 * `pausadoMs` es null y se cuenta desde `inicioMs`. En pausa, `pausadoMs` es lo
 * que llevaba al pausar y `inicioMs` no se usa hasta reanudar.
 */
export type CronometroSesion = { inicioMs: number; pausadoMs: number | null };

/** Segundos que marca el cronómetro: congelado si está en pausa, desde el inicio si corre. */
export function segundosDelCronometro(cronometro: CronometroSesion, ahoraMs: number): number {
  if (cronometro.pausadoMs !== null) return Math.floor(cronometro.pausadoMs / 1000);
  return segundosTranscurridos(cronometro.inicioMs, ahoraMs);
}

/** Congela lo transcurrido. Si ya estaba en pausa no cambia nada. */
export function pausarCronometro(cronometro: CronometroSesion, ahoraMs: number): CronometroSesion {
  if (cronometro.pausadoMs !== null) return cronometro;
  return { ...cronometro, pausadoMs: Math.max(0, ahoraMs - cronometro.inicioMs) };
}

/** Sigue desde lo que llevaba, sin contar el rato en pausa. Si ya corría no cambia nada. */
export function reanudarCronometro(cronometro: CronometroSesion, ahoraMs: number): CronometroSesion {
  if (cronometro.pausadoMs === null) return cronometro;
  return { inicioMs: ahoraMs - cronometro.pausadoMs, pausadoMs: null };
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
