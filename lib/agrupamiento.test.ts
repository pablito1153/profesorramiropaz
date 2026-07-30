import { describe, expect, it } from "vitest";
import {
  agruparEnCorridas,
  cantidadDeVueltas,
  esSeleccionContigua,
  nombreDeGrupo,
  tieneSeriesDistintas,
} from "./agrupamiento";

/** Ejercicio mínimo con lo que las funciones puras necesitan. */
function ej(nombre: string, agrupadoConAnterior: boolean, series = 4) {
  return { nombre, agrupadoConAnterior, series };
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
