import { numeroDeFecha, porTandas } from "./por-tandas";

/** Lo que puede estar haciendo el personaje de la portada. Cada uno es un movimiento de `public/personaje/modelo.glb`. */
export const EJERCICIOS = ["correr", "sentadillas", "saltos", "flexiones", "estocadas", "press"] as const;
export type Ejercicio = (typeof EJERCICIOS)[number];

export function esEjercicio(valor: unknown): valor is Ejercicio {
  return EJERCICIOS.includes(valor as Ejercicio);
}

/**
 * El ejercicio del personaje en una fecha. `orden` es el lugar del entrenamiento
 * en el plan (ver `ordenDelDia`): así cada día de la semana muestra uno distinto.
 * Es un adorno: no mira ni el nombre del día ni lo que hay que entrenar.
 */
export function ejercicioDelDia(fechaISO: string, orden = 0): Ejercicio {
  return porTandas(EJERCICIOS, numeroDeFecha(fechaISO) + orden);
}
