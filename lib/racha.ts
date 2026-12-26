/**
 * La constancia del alumno, semana por semana (lunes a domingo). Todo sobre
 * fechas "YYYY-MM-DD" de Argentina.
 */
import { fechaISO } from "./fecha";
import { inicioDeSemana } from "./resumen-semanal";

export type SemanaRacha = { desde: string; dias: number; cumplida: boolean };

function moverSemanas(lunes: string, semanas: number): string {
  const [anio, mes, dia] = lunes.split("-").map(Number);
  return fechaISO(new Date(anio, mes - 1, dia + semanas * 7));
}

/**
 * Cuántas semanas seguidas llegó a su meta y las últimas `cantidad`, de la más
 * vieja a la actual. Cuenta días entrenados (dos rutinas el mismo día suman
 * uno). La semana en curso suma si ya llegó, pero si todavía no, no corta la
 * racha: le queda tiempo. Sin meta cargada, alcanza con entrenar una vez.
 */
export function rachaSemanal(
  fechas: string[],
  meta: number | null,
  hoyISO: string,
  cantidad = 8,
): { racha: number; semanas: SemanaRacha[] } {
  const objetivo = Math.max(1, meta ?? 1);
  const diasPorSemana = new Map<string, number>();
  for (const fecha of new Set(fechas)) {
    const lunes = inicioDeSemana(fecha);
    diasPorSemana.set(lunes, (diasPorSemana.get(lunes) ?? 0) + 1);
  }
  const actual = inicioDeSemana(hoyISO);
  const cumplida = (lunes: string) => (diasPorSemana.get(lunes) ?? 0) >= objetivo;

  let racha = 0;
  let lunes = cumplida(actual) ? actual : moverSemanas(actual, -1);
  while (cumplida(lunes)) {
    racha++;
    lunes = moverSemanas(lunes, -1);
  }

  const semanas = Array.from({ length: cantidad }, (_, i) => {
    const desde = moverSemanas(actual, i - cantidad + 1);
    return { desde, dias: diasPorSemana.get(desde) ?? 0, cumplida: cumplida(desde) };
  });
  return { racha, semanas };
}

/** Los días que ocupan todo el alto en las barras. Nunca menos de 3: si no, un solo entreno ya llenaría la barra. */
export function topeDeDias(semanas: SemanaRacha[], meta: number | null): number {
  return Math.max(3, meta ?? 0, ...semanas.map((s) => s.dias));
}
