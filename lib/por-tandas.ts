/** Orden al azar, pero siempre el mismo para la misma semilla. */
function barajar<T>(lista: readonly T[], semilla: number): T[] {
  const orden = [...lista];
  let n = Math.imul(semilla + 1, 2654435761) >>> 0;
  for (let i = orden.length - 1; i > 0; i--) {
    n = (Math.imul(n ^ (n >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    const j = n % (i + 1);
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  return orden;
}

/**
 * Reparte una lista (de 4 o más, sin repetidos) a lo largo del tiempo: salen
 * todos antes de repetir alguno, en un orden distinto cada vez, y nunca el mismo
 * en dos posiciones que estén a uno o dos lugares de distancia.
 */
export function porTandas<T>(lista: readonly T[], posicion: number, semilla = 0): T {
  const total = lista.length;
  const tanda = Math.floor(posicion / total);
  const orden = barajar(lista, tanda + semilla);
  // Los que cerraron la tanda anterior no pueden abrir ésta: pasan detrás de los
  // demás. Los dos últimos nunca se mueven, así que alcanza con mirar el orden base.
  const recientes = barajar(lista, tanda - 1 + semilla).slice(-2);
  const inicio = orden.slice(0, -2);
  const acomodado = [
    ...inicio.filter((x) => !recientes.includes(x)),
    ...inicio.filter((x) => recientes.includes(x)),
    ...orden.slice(-2),
  ];
  return acomodado[posicion - tanda * total];
}

/** Las fechas (YYYY-MM-DD) como números corridos: mañana es siempre hoy más uno. */
export function numeroDeFecha(fechaISO: string): number {
  return Math.floor(Date.parse(`${fechaISO}T00:00:00Z`) / 86_400_000);
}
