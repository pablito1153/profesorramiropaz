import { describe, expect, it } from "vitest";
import { agruparTipsPorCategoria, esSeccionTip } from "./tips";

describe("agruparTipsPorCategoria", () => {
  it("agrupa manteniendo el orden de aparición de cada categoría", () => {
    const tips = [
      { categoria: "Hidratación", titulo: "A" },
      { categoria: "Sueño", titulo: "B" },
      { categoria: "Hidratación", titulo: "C" },
    ];

    const grupos = agruparTipsPorCategoria(tips);

    expect(grupos.map((g) => g.categoria)).toEqual(["Hidratación", "Sueño"]);
    expect(grupos[0].tips.map((t) => t.titulo)).toEqual(["A", "C"]);
    expect(grupos[1].tips.map((t) => t.titulo)).toEqual(["B"]);
  });

  it("devuelve una lista vacía si no hay tips", () => {
    expect(agruparTipsPorCategoria([])).toEqual([]);
  });
});

describe("esSeccionTip", () => {
  it("acepta las dos secciones reales", () => {
    expect(esSeccionTip("contenido")).toBe(true);
    expect(esSeccionTip("suplementacion")).toBe(true);
  });

  it("rechaza el nombre escrito como lo ve el usuario", () => {
    expect(esSeccionTip("Suplementación")).toBe(false);
    expect(esSeccionTip("Contenido")).toBe(false);
  });

  it("rechaza lo que no es una sección", () => {
    expect(esSeccionTip("")).toBe(false);
    expect(esSeccionTip(undefined)).toBe(false);
    expect(esSeccionTip(null)).toBe(false);
    expect(esSeccionTip(5)).toBe(false);
  });
});
