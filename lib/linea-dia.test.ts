import { describe, expect, it } from "vitest";
import { tramosCompletos } from "./linea-dia";

describe("tramosCompletos", () => {
  it("un tramo se completa sólo si las dos comidas que une están planificadas", () => {
    expect(tramosCompletos([true, true, false, true, true])).toEqual([true, false, false, true]);
  });

  it("un día vacío no tiene tramos completos", () => {
    expect(tramosCompletos([false, false, false])).toEqual([false, false]);
  });

  it("con una sola fila no hay tramos", () => {
    expect(tramosCompletos([true])).toEqual([]);
    expect(tramosCompletos([])).toEqual([]);
  });
});
