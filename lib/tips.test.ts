import { describe, expect, it } from "vitest";
import { agruparTipsPorCategoria } from "./tips";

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
