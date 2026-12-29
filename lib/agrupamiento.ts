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

export type ConFlagDeGrupo = {
  agrupadoConAnterior: boolean;
  /** Dentro de un grupo: va pegado al anterior en la misma serie, sin parar. */
  seguidoConAnterior?: boolean;
};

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

/**
 * Saca el ejercicio de la posición `indice` sin re-parentar la corrida.
 *
 * Si el que sale era la cabeza de una corrida de 2+, al que le seguía hay que
 * apagarle el flag: si no, se engancha con el vecino de arriba, que nunca tuvo
 * nada que ver con el grupo. Se apaga SOLO el del que queda inmediatamente
 * después, así el resto de la corrida sigue enganchado y el grupo se achica en
 * vez de disolverse: sacando A de [A, B(true), C(true)] queda [B, C(true)].
 *
 * Con un índice fuera de rango devuelve la lista tal cual (el llamador puede
 * venir de un `findIndex` que no encontró nada).
 */
export function conEjercicioEliminado<T extends ConFlagDeGrupo>(ejercicios: T[], indice: number): T[] {
  if (indice < 0 || indice >= ejercicios.length) return ejercicios;

  const restantes = ejercicios.filter((_, i) => i !== indice);
  // El flag del primero se ignora, así que el que sale de la posición 0 cuenta
  // como cabeza aunque venga con el flag prendido (dato viejo o arrastre).
  const eraCabeza = indice === 0 || !ejercicios[indice].agrupadoConAnterior;
  const huerfano = restantes[indice]; // el que estaba justo abajo, si había alguno
  if (!eraCabeza || !huerfano?.agrupadoConAnterior) return restantes;

  return restantes.map((e, i) => (i === indice ? { ...e, agrupadoConAnterior: false } : e));
}

/**
 * Mete `nuevo` en la posición `indice`, heredando el flag del que la ocupaba.
 *
 * Heredar es lo que hace que soltar una tarjeta en el medio de una biserie la
 * meta ADENTRO del grupo —que es lo que el hueco del arrastre venía
 * prometiendo— en vez de partirlo y robarle el nombre. El desplazado conserva
 * el suyo, así que la corrida sólo crece.
 *
 * Dos bordes: al final de la lista no hay a quién heredarle, así que entra
 * suelta; y en la posición 0 entra como cabeza, con el flag del que era cabeza
 * apagado para que el recién llegado no se lo coma.
 */
export function conEjercicioInsertado<T extends ConFlagDeGrupo>(ejercicios: T[], indice: number, nuevo: T): T[] {
  const posicion = Math.max(0, Math.min(indice, ejercicios.length));
  const ocupante: T | undefined = ejercicios[posicion];
  const heredado = posicion === 0 || ocupante === undefined ? false : ocupante.agrupadoConAnterior;
  const resto =
    posicion === 0 && ocupante?.agrupadoConAnterior
      ? [{ ...ocupante, agrupadoConAnterior: false }, ...ejercicios.slice(1)]
      : ejercicios.slice(posicion);

  return [
    ...ejercicios.slice(0, posicion),
    {
      ...nuevo,
      agrupadoConAnterior: heredado,
      // También hereda si el grupo va seguido: el que venía de otro lado con
      // la marca prendida no puede convertir una biserie en una serie combinada.
      seguidoConAnterior: heredado && (ocupante?.seguidoConAnterior ?? false),
    },
    ...resto,
  ];
}

/**
 * true si los ejercicios del grupo se hacen seguidos adentro de cada serie
 * ("10 bolitas y, sin parar, 10 crunch"), en vez de alternar series completas
 * con su descanso como en una biserie. Alcanza con que uno esté marcado: el
 * grupo es una sola cosa, no se puede hacer mitad y mitad. La marca del
 * primero se ignora, igual que la de agrupado.
 */
export function esGrupoSeguido(grupo: { seguidoConAnterior?: boolean }[]): boolean {
  return grupo.length > 1 && grupo.slice(1).some((e) => e.seguidoConAnterior);
}

/** Cómo se rotula un grupo en las vistas de solo lectura: "Biserie · alternados" o "Misma serie · seguidos". */
export function rotuloDeGrupo(grupo: { seguidoConAnterior?: boolean }[]): string {
  return esGrupoSeguido(grupo) ? "Misma serie · seguidos, sin parar" : `${nombreDeGrupo(grupo.length)} · alternados`;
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
