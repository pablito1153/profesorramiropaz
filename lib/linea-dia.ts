/**
 * La línea del día en "Mis comidas": una fila por comida, unidas por tramos.
 * El tramo entre dos filas se pinta cuando las dos están planificadas, así la
 * línea se va completando a medida que se arma el día.
 *
 * `planificadas[i]` dice si la fila i tiene algo; devuelve un valor por tramo
 * (entre la fila i y la i+1).
 */
export function tramosCompletos(planificadas: boolean[]): boolean[] {
  return planificadas.slice(1).map((siguiente, i) => planificadas[i] && siguiente);
}
