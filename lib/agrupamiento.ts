/**
 * Un grupo de ejercicios alternados (biserie/triserie/circuito) NO es una
 * entidad guardada: es una corrida de ejercicios consecutivos dentro de un
 * bloque, derivada del flag `agrupadoConAnterior` de cada uno. Se eligió así
 * en vez de un id de grupo para que reordenar por arrastre, duplicar días y
 * aplicar plantillas no tengan que revalidar contigüidad ni remapear ids: el
 * grupo sale del orden, así que no existe el estado inválido.
 *
 * Módulo puro a propósito (sin React ni Supabase): lo consumen el constructor
 * del admin y las dos vistas del alumno, y es lo único de esta feature que
 * tiene tests.
 */

export type ConFlagDeGrupo = { agrupadoConAnterior: boolean };

/**
 * Parte una lista plana de ejercicios en corridas. Una corrida de un solo
 * elemento es un ejercicio suelto; de dos o más, un grupo alternado.
 *
 * El flag del primer ejercicio se ignora: no hay nadie arriba con quien
 * agruparse. Puede llegar en true si el profe arrastró una tarjeta agrupada
 * al principio del bloque; el RPC lo normaliza a false al guardar, pero la
 * vista no depende de que eso ya haya pasado.
 */
export function agruparEnCorridas<T extends ConFlagDeGrupo>(ejercicios: T[]): T[][] {
  const corridas: T[][] = [];
  for (const [indice, ejercicio] of ejercicios.entries()) {
    if (indice === 0 || !ejercicio.agrupadoConAnterior) corridas.push([ejercicio]);
    else corridas[corridas.length - 1].push(ejercicio);
  }
  return corridas;
}

/** Cómo se llama un grupo según cuántos ejercicios tiene. No se guarda en ningún lado. */
export function nombreDeGrupo(cantidad: number): string {
  if (cantidad === 2) return "Biserie";
  if (cantidad === 3) return "Triserie";
  return "Circuito";
}

/**
 * Cuántas veces se recorre el grupo. Es el máximo de series de sus miembros:
 * si uno tiene 4 y otro 3, la última vuelta la hace solo el de 4.
 */
export function cantidadDeVueltas(grupo: { series: number }[]): number {
  return grupo.reduce((maximo, ejercicio) => Math.max(maximo, ejercicio.series), 0);
}

/** Para el aviso del constructor: el profe puede guardarlas distintas, pero se le avisa. */
export function tieneSeriesDistintas(grupo: { series: number }[]): boolean {
  return new Set(grupo.map((ejercicio) => ejercicio.series)).size > 1;
}

/**
 * Solo se pueden agrupar ejercicios pegados: el grupo se deriva del orden, así
 * que una selección con huecos no se puede representar sin mover tarjetas, y
 * mover tarjetas sin que el profe lo pida es más sorpresivo que pedirle que
 * las acomode.
 */
export function esSeleccionContigua(indices: number[]): boolean {
  if (indices.length < 2) return false;
  const ordenados = [...indices].sort((a, b) => a - b);
  return ordenados.every((n, i) => i === 0 || n === ordenados[i - 1] + 1);
}
