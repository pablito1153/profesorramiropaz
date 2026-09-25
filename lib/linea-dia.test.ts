import { describe, expect, it } from "vitest";
import { COLOR_MOMENTO_POR_DEFECTO, colorDelMomento, mezclarColores, tramosCompletos } from "./linea-dia";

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

describe("colorDelMomento", () => {
  it("cada momento del día tiene su color, y el almuerzo es el verde de Nutrición", () => {
    const colores = ["desayuno", "colacion", "almuerzo", "merienda", "cena"].map(colorDelMomento);
    expect(new Set(colores).size).toBe(5);
    expect(colorDelMomento("almuerzo")).toBe("#9ddcad");
  });

  it("una categoría que agregue el admin cae en el verde de la sección", () => {
    expect(colorDelMomento("brunch")).toBe(COLOR_MOMENTO_POR_DEFECTO);
  });
});

describe("mezclarColores", () => {
  it("el punto medio entre dos colores", () => {
    expect(mezclarColores("#000000", "#ffffff")).toBe("#808080");
    expect(mezclarColores("#9ddcad", "#9ddcad")).toBe("#9ddcad");
  });
});
