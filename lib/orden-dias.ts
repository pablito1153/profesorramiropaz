/**
 * Aritmética de mover un día de entrenamiento de lugar: sacarlo de su semana,
 * insertarlo en otra (o en otra posición de la misma) y renumerar las dos
 * semanas de 1 en adelante.
 *
 * Vive acá, puro y sin base de datos, porque hay dos consumidores que tienen
 * que coincidir exactamente: el selector de días lo usa para pintar el
 * resultado apenas soltás el día (sin esperar al servidor), y la función SQL
 * `mover_dia` hace la misma cuenta del lado de la base. Si los dos cálculos se
 * separaran, el optimismo de la UI mentiría.
 *
 * La renumeración densa (sin huecos) no es cosmética: la base tiene un índice
 * único sobre `(alumno_id, numero_semana, numero_dia)` y un CHECK que exige
 * `numero_dia` entre 1 y 5, así que un hueco rompe el tope antes de tiempo
 * — el mismo motivo por el que `eliminarDia` corre los días que quedan.
 */

export const MAX_DIAS_POR_SEMANA = 5;

export type DiaOrdenable = { id: string; numeroSemana: number; numeroDia: number };

export type ResultadoMovimiento<T> = { ok: true; dias: T[] } | { ok: false; error: string };

function ordenados<T extends DiaOrdenable>(lista: T[], numeroSemana: number): T[] {
  return lista.filter((d) => d.numeroSemana === numeroSemana).sort((a, b) => a.numeroDia - b.numeroDia);
}

/**
 * Devuelve la lista completa con el día `diaId` reubicado en la posición
 * `posicionDestino` (índice base 0) de `semanaDestino`. No modifica la lista
 * recibida: los días que cambian de número vuelven como objetos nuevos.
 */
export function moverDiaEnLista<T extends DiaOrdenable>(
  dias: T[],
  diaId: string,
  semanaDestino: number,
  posicionDestino: number,
): ResultadoMovimiento<T> {
  const dia = dias.find((d) => d.id === diaId);
  if (!dia) return { ok: false, error: "Ese día ya no existe." };

  const semanaOrigen = dia.numeroSemana;
  const mismaSemana = semanaOrigen === semanaDestino;

  const destino = ordenados(dias, semanaDestino).filter((d) => d.id !== diaId);
  if (!mismaSemana && destino.length >= MAX_DIAS_POR_SEMANA) {
    return { ok: false, error: `La Semana ${semanaDestino} ya tiene el máximo de ${MAX_DIAS_POR_SEMANA} días.` };
  }

  destino.splice(Math.max(0, Math.min(posicionDestino, destino.length)), 0, dia);

  // La semana de origen sólo se recalcula si es otra: si es la misma, ya
  // quedó cubierta por `destino` (que incluye al día movido).
  const renumerados = new Map<string, T>();
  for (const [i, d] of destino.entries()) {
    renumerados.set(d.id, { ...d, numeroSemana: semanaDestino, numeroDia: i + 1 });
  }
  if (!mismaSemana) {
    for (const [i, d] of ordenados(dias, semanaOrigen)
      .filter((d) => d.id !== diaId)
      .entries()) {
      renumerados.set(d.id, { ...d, numeroDia: i + 1 });
    }
  }

  return { ok: true, dias: dias.map((d) => renumerados.get(d.id) ?? d) };
}
