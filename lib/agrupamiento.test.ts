import { describe, expect, it } from "vitest";
import {
  agruparEnCorridas,
  cantidadDeVueltas,
  conEjercicioEliminado,
  conEjercicioInsertado,
  esGrupoSeguido,
  esSeleccionContigua,
  nombreDeGrupo,
  rotuloDeGrupo,
  tieneSeriesDistintas,
} from "./agrupamiento";

/** Ejercicio mínimo con lo que las funciones puras necesitan. */
function ej(
  nombre: string,
  agrupadoConAnterior: boolean,
  series = 4,
): { nombre: string; agrupadoConAnterior: boolean; series: number; seguidoConAnterior?: boolean } {
  return { nombre, agrupadoConAnterior, series };
}

/** `[nombre, flag]` de cada ejercicio: alcanza para leer la corrida de un vistazo. */
function flags(ejercicios: { nombre: string; agrupadoConAnterior: boolean }[]) {
  return ejercicios.map((e) => [e.nombre, e.agrupadoConAnterior] as const);
}

describe("agruparEnCorridas", () => {
  it("deja cada ejercicio suelto en su propia corrida cuando nadie está agrupado", () => {
    const corridas = agruparEnCorridas([ej("Sentadilla", false), ej("Prensa", false)]);
    expect(corridas.map((c) => c.map((e) => e.nombre))).toEqual([["Sentadilla"], ["Prensa"]]);
  });

  it("junta en una corrida al que tiene el flag con el anterior", () => {
    const corridas = agruparEnCorridas([
      ej("Sentadilla", false),
      ej("Estocada", true),
      ej("Prensa", false),
      ej("Peso muerto", false),
    ]);
    expect(corridas.map((c) => c.map((e) => e.nombre))).toEqual([
      ["Sentadilla", "Estocada"],
      ["Prensa"],
      ["Peso muerto"],
    ]);
  });

  it("encadena tres o más en una sola corrida", () => {
    const corridas = agruparEnCorridas([ej("A", false), ej("B", true), ej("C", true)]);
    expect(corridas).toHaveLength(1);
    expect(corridas[0]).toHaveLength(3);
  });

  it("ignora el flag en el primero: no hay nadie arriba con quien agruparse", () => {
    const corridas = agruparEnCorridas([ej("Sentadilla", true), ej("Prensa", false)]);
    expect(corridas.map((c) => c.map((e) => e.nombre))).toEqual([["Sentadilla"], ["Prensa"]]);
  });

  it("devuelve lista vacía para un bloque sin ejercicios", () => {
    expect(agruparEnCorridas([])).toEqual([]);
  });
});

describe("conEjercicioEliminado", () => {
  it("no deja que el vecino de arriba adopte al grupo cuando se borra la cabeza", () => {
    // [Prensa, Sentadilla, Estocada] con Sentadilla+Estocada agrupados: borrar
    // Sentadilla no puede convertir a Prensa en parte de la biserie.
    const quedan = conEjercicioEliminado(
      [ej("Prensa", false), ej("Sentadilla", false), ej("Estocada", true)],
      1,
    );
    expect(flags(quedan)).toEqual([
      ["Prensa", false],
      ["Estocada", false],
    ]);
  });

  it("achica la corrida sin disolverla: sacando la cabeza de tres quedan dos agrupados", () => {
    const quedan = conEjercicioEliminado([ej("A", false), ej("B", true), ej("C", true)], 0);
    expect(flags(quedan)).toEqual([
      ["B", false],
      ["C", true],
    ]);
    expect(agruparEnCorridas(quedan)).toHaveLength(1);
  });

  it("deja el resto enganchado cuando el que sale es del medio del grupo", () => {
    const quedan = conEjercicioEliminado([ej("A", false), ej("B", true), ej("C", true)], 1);
    expect(flags(quedan)).toEqual([
      ["A", false],
      ["C", true],
    ]);
  });

  it("no toca nada cuando el que sale es el último del grupo", () => {
    const quedan = conEjercicioEliminado([ej("A", false), ej("B", true), ej("C", true)], 2);
    expect(flags(quedan)).toEqual([
      ["A", false],
      ["B", true],
    ]);
  });

  it("no toca al de abajo si el que sale estaba suelto", () => {
    const quedan = conEjercicioEliminado([ej("A", false), ej("B", false), ej("C", true)], 0);
    expect(flags(quedan)).toEqual([
      ["B", false],
      ["C", true],
    ]);
  });

  it("apaga el flag del que sube a la posición 0 aunque el que salía viniera con el flag prendido", () => {
    // El flag del primero se ignora al dibujar, pero si no lo apagamos acá el
    // que queda arriba de todo se lleva un true que ya no significa nada.
    const quedan = conEjercicioEliminado([ej("A", true), ej("B", true)], 0);
    expect(flags(quedan)).toEqual([["B", false]]);
  });

  it("devuelve la lista tal cual con un índice fuera de rango", () => {
    const lista = [ej("A", false), ej("B", true)];
    expect(conEjercicioEliminado(lista, -1)).toBe(lista);
    expect(conEjercicioEliminado(lista, 2)).toBe(lista);
  });

  it("no muta la lista original", () => {
    const lista = [ej("A", false), ej("B", true)];
    conEjercicioEliminado(lista, 0);
    expect(flags(lista)).toEqual([
      ["A", false],
      ["B", true],
    ]);
  });
});

describe("conEjercicioInsertado", () => {
  it("mete al nuevo adentro del grupo al soltarlo en el medio de una biserie", () => {
    const lista = conEjercicioInsertado([ej("A", false), ej("B", true)], 1, ej("X", false));
    expect(flags(lista)).toEqual([
      ["A", false],
      ["X", true],
      ["B", true],
    ]);
    expect(agruparEnCorridas(lista)).toHaveLength(1);
  });

  it("no arma un grupo al soltar entre dos ejercicios sueltos", () => {
    const lista = conEjercicioInsertado([ej("A", false), ej("B", false)], 1, ej("X", true));
    expect(flags(lista)).toEqual([
      ["A", false],
      ["X", false],
      ["B", false],
    ]);
  });

  it("entra suelto al final del bloque", () => {
    const lista = conEjercicioInsertado([ej("A", false), ej("B", true)], 2, ej("X", true));
    expect(flags(lista)).toEqual([
      ["A", false],
      ["B", true],
      ["X", false],
    ]);
  });

  it("entra suelto en un bloque vacío", () => {
    expect(flags(conEjercicioInsertado([], 0, ej("X", true)))).toEqual([["X", false]]);
  });

  it("en la posición 0 entra como cabeza y no se come al que era cabeza", () => {
    const lista = conEjercicioInsertado([ej("A", false), ej("B", true)], 0, ej("X", true));
    expect(flags(lista)).toEqual([
      ["X", false],
      ["A", false],
      ["B", true],
    ]);
    // X queda suelto; A+B siguen siendo la biserie de siempre.
    expect(agruparEnCorridas(lista).map((c) => c.length)).toEqual([1, 2]);
  });

  it("en la posición 0 apaga el flag colgado del que era primero", () => {
    const lista = conEjercicioInsertado([ej("A", true), ej("B", true)], 0, ej("X", false));
    expect(flags(lista)).toEqual([
      ["X", false],
      ["A", false],
      ["B", true],
    ]);
  });

  it("acota un índice más grande que la lista al final", () => {
    const lista = conEjercicioInsertado([ej("A", false)], 9, ej("X", true));
    expect(flags(lista)).toEqual([
      ["A", false],
      ["X", false],
    ]);
  });

  it("no muta la lista original", () => {
    const lista = [ej("A", false), ej("B", true)];
    conEjercicioInsertado(lista, 1, ej("X", false));
    expect(lista).toHaveLength(2);
    expect(flags(lista)).toEqual([
      ["A", false],
      ["B", true],
    ]);
  });
});

describe("mover una tarjeta = eliminar y después insertar", () => {
  it("no deja huérfano al de abajo cuando la cabeza se va a otro bloque", () => {
    // [Prensa, Sentadilla, Estocada] con Sentadilla+Estocada agrupados:
    // arrastrar Sentadilla a otro bloque no puede agrupar Prensa con Estocada.
    const origen = conEjercicioEliminado(
      [ej("Prensa", false), ej("Sentadilla", false), ej("Estocada", true)],
      1,
    );
    const destino = conEjercicioInsertado([ej("Remo", false)], 1, ej("Sentadilla", false));
    expect(flags(origen)).toEqual([
      ["Prensa", false],
      ["Estocada", false],
    ]);
    expect(flags(destino)).toEqual([
      ["Remo", false],
      ["Sentadilla", false],
    ]);
  });

  it("reordenar dentro del mismo bloque no arrastra el flag a un grupo ajeno", () => {
    // [A, B(true), C] → mover C entre A y B. C entra al grupo (el hueco se
    // dibuja adentro) y nadie queda con un flag que no le corresponde.
    const sinC = conEjercicioEliminado([ej("A", false), ej("B", true), ej("C", false)], 2);
    const lista = conEjercicioInsertado(sinC, 1, ej("C", false));
    expect(flags(lista)).toEqual([
      ["A", false],
      ["C", true],
      ["B", true],
    ]);
  });
});

describe("nombreDeGrupo", () => {
  it("nombra según el tamaño", () => {
    expect(nombreDeGrupo(2)).toBe("Biserie");
    expect(nombreDeGrupo(3)).toBe("Triserie");
    expect(nombreDeGrupo(4)).toBe("Circuito");
    expect(nombreDeGrupo(7)).toBe("Circuito");
  });
});

describe("cantidadDeVueltas", () => {
  it("es la mayor cantidad de series del grupo", () => {
    expect(cantidadDeVueltas([ej("A", false, 4), ej("B", true, 3)])).toBe(4);
  });

  it("es esa misma cantidad cuando todos tienen las mismas series", () => {
    expect(cantidadDeVueltas([ej("A", false, 3), ej("B", true, 3)])).toBe(3);
  });

  it("es 0 para un grupo vacío", () => {
    expect(cantidadDeVueltas([])).toBe(0);
  });
});

describe("tieneSeriesDistintas", () => {
  it("es true cuando los miembros no coinciden", () => {
    expect(tieneSeriesDistintas([ej("A", false, 4), ej("B", true, 3)])).toBe(true);
  });

  it("es false cuando todos coinciden", () => {
    expect(tieneSeriesDistintas([ej("A", false, 4), ej("B", true, 4)])).toBe(false);
  });
});

describe("esSeleccionContigua", () => {
  it("acepta índices pegados, en cualquier orden", () => {
    expect(esSeleccionContigua([1, 2])).toBe(true);
    expect(esSeleccionContigua([3, 1, 2])).toBe(true);
  });

  it("rechaza índices con un hueco en el medio", () => {
    expect(esSeleccionContigua([0, 2])).toBe(false);
  });

  it("rechaza una selección de menos de dos", () => {
    expect(esSeleccionContigua([1])).toBe(false);
    expect(esSeleccionContigua([])).toBe(false);
  });
});

describe("grupos seguidos (misma serie)", () => {
  const seguido = (nombre: string, agrupadoConAnterior: boolean, seguidoConAnterior: boolean) => ({
    ...ej(nombre, agrupadoConAnterior),
    seguidoConAnterior,
  });

  it("es seguido si alguno, sin contar al primero, está marcado", () => {
    expect(esGrupoSeguido([seguido("Bolitas", false, false), seguido("Crunch", true, true)])).toBe(true);
    expect(esGrupoSeguido([seguido("Remo", false, true), seguido("Press", true, false)])).toBe(false);
    expect(esGrupoSeguido([seguido("Bolitas", false, true)])).toBe(false);
  });

  it("los datos viejos, sin la marca, siguen siendo una biserie", () => {
    expect(esGrupoSeguido([ej("Remo", false), ej("Press", true)])).toBe(false);
    expect(rotuloDeGrupo([ej("Remo", false), ej("Press", true)])).toBe("Biserie · alternados");
  });

  it("el que se suelta en medio de un grupo seguido queda seguido", () => {
    const con = conEjercicioInsertado([seguido("Bolitas", false, false), seguido("Crunch", true, true)], 1, ej("Plancha", false));
    expect(con.map((e) => [e.nombre, e.agrupadoConAnterior, e.seguidoConAnterior])).toEqual([
      ["Bolitas", false, false],
      ["Plancha", true, true],
      ["Crunch", true, true],
    ]);
  });

  it("llevar un seguido a una biserie no la convierte en serie combinada", () => {
    const con = conEjercicioInsertado([seguido("Remo", false, false), seguido("Press", true, false)], 1, seguido("Crunch", true, true));
    expect(esGrupoSeguido(con)).toBe(false);
  });
});
