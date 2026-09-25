import { describe, expect, it } from "vitest";
import { nutriente, nutrienteDelPlato } from "./nutrientes";

describe("nutrienteDelPlato", () => {
  it("en el plato las legumbres van sin el detalle entre paréntesis", () => {
    const items = nutrienteDelPlato("carbohidratos").ejemplos.flatMap((g) => g.items);
    expect(items).toContain("Legumbres");
    expect(items.some((item) => item.startsWith("Legumbres ("))).toBe(false);
  });

  it("no toca los demás ejemplos ni el nutriente completo", () => {
    expect(nutrienteDelPlato("grasas").ejemplos).toEqual(nutriente("grasas").ejemplos);
    expect(nutriente("hidratos").ejemplos.flatMap((g) => g.items)).toContain(
      "Legumbres (lentejas, garbanzos, porotos, arvejas, soja)",
    );
  });
});
