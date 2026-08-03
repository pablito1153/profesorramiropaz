import { describe, expect, it } from "vitest";
import { ordenarEjercicios, ultimosCreados } from "./orden-ejercicios";

function ej(nombre: string, creadoEn: string) {
  return { nombre, creadoEn };
}

/** Tres del lote de importación (mismo instante) más dos cargados a mano después. */
const LOTE = "2026-07-20T14:00:00.000Z";
const catalogo = [
  ej("Zancada", LOTE),
  ej("Press banca", "2026-08-01T10:00:00.000Z"),
  ej("Abdominales", LOTE),
  ej("Remo", "2026-08-03T09:00:00.000Z"),
  ej("Curl", LOTE),
];

describe("ordenarEjercicios", () => {
  it("pone los más nuevos primero", () => {
    const nombres = ordenarEjercicios(catalogo, "nuevos").map((e) => e.nombre);
    expect(nombres.slice(0, 2)).toEqual(["Remo", "Press banca"]);
  });

  it("desempata por nombre los que se importaron en el mismo instante", () => {
    const nombres = ordenarEjercicios(catalogo, "nuevos").map((e) => e.nombre);
    expect(nombres.slice(2)).toEqual(["Abdominales", "Curl", "Zancada"]);
  });

  it("invierte el orden con 'viejos' y sigue desempatando alfabéticamente", () => {
    const nombres = ordenarEjercicios(catalogo, "viejos").map((e) => e.nombre);
    expect(nombres).toEqual(["Abdominales", "Curl", "Zancada", "Press banca", "Remo"]);
  });

  it("ordena por nombre en los dos sentidos", () => {
    expect(ordenarEjercicios(catalogo, "nombre-asc").map((e) => e.nombre)).toEqual([
      "Abdominales",
      "Curl",
      "Press banca",
      "Remo",
      "Zancada",
    ]);
    expect(ordenarEjercicios(catalogo, "nombre-desc")[0].nombre).toBe("Zancada");
  });

  it("ignora tildes y mayúsculas al comparar nombres", () => {
    const lista = [ej("ábdomen", LOTE), ej("Abdomen lateral", LOTE)];
    expect(ordenarEjercicios(lista, "nombre-asc").map((e) => e.nombre)).toEqual([
      "ábdomen",
      "Abdomen lateral",
    ]);
  });

  it("no muta la lista original", () => {
    const original = [...catalogo];
    ordenarEjercicios(catalogo, "nuevos");
    expect(catalogo).toEqual(original);
  });
});

describe("ultimosCreados", () => {
  it("recorta a la cantidad pedida", () => {
    expect(ultimosCreados(catalogo, 2).map((e) => e.nombre)).toEqual(["Remo", "Press banca"]);
  });

  it("devuelve todo si hay menos que el tope", () => {
    expect(ultimosCreados(catalogo, 99)).toHaveLength(5);
  });

  it("con el catálogo vacío no explota", () => {
    expect(ultimosCreados([], 8)).toEqual([]);
  });
});
