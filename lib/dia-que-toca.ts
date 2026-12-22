import type { EntrenamientoDia, EntrenamientoSemana } from "./rutinas";

/** El día que le toca al alumno: el primero sin completar, en orden. Null si ya completó todo el período. */
export function diaQueToca(semanas: EntrenamientoSemana[]): { semana: EntrenamientoSemana; dia: EntrenamientoDia } | null {
  for (const semana of semanas) {
    const dia = semana.dias.find((d) => !d.sesion);
    if (dia) return { semana, dia };
  }
  return null;
}
