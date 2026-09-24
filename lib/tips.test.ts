import { describe, expect, it } from "vitest";
import { agruparTipsPorCategoria, buscarTips, esSeccionTip } from "./tips";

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
    expect(esSeccionTip("objetivo")).toBe(true);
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

describe("buscarTips", () => {
  const tips = [
    { categoria: "Hidratación", titulo: "Tomá agua antes de entrenar", contenido: "Medio litro una hora antes." },
    { categoria: "Descanso", titulo: "Dormí bien", contenido: "Entre 7 y 8 horas por noche." },
  ];

  it("sin términos devuelve todos", () => {
    expect(buscarTips(tips, "  ")).toEqual(tips);
  });

  it("busca en título, contenido y categoría, sin importar tildes ni mayúsculas", () => {
    expect(buscarTips(tips, "HIDRATACION")).toEqual([tips[0]]);
    expect(buscarTips(tips, "noche")).toEqual([tips[1]]);
    expect(buscarTips(tips, "toma")).toEqual([tips[0]]);
  });

  it("con varias palabras exige todas, en cualquier orden", () => {
    expect(buscarTips(tips, "litro agua")).toEqual([tips[0]]);
    expect(buscarTips(tips, "agua noche")).toEqual([]);
  });
});
