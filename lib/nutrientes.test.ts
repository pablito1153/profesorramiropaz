import { describe, expect, it } from "vitest";
import { nutriente, nutrienteDelPlato } from "./nutrientes";

describe("nutrienteDelPlato", () => {
  it("en el plato las legumbres van sin el detalle entre paréntesis", () => {
    const items = nutrienteDelPlato("carbohidratos").ejemplos.flatMap((g) => g.items);
    expect(items).toContain("Legumbres");
    expect(items.some((item) => item.startsWith("Legumbres ("))).toBe(false);
  });

  it("con objetivo, usa los ejemplos de la nutri separados por comida", () => {
    const hidratos = nutrienteDelPlato("carbohidratos", "descenso-de-peso");
    expect(hidratos.nombre).toBe("Hidratos de carbono");
    expect(hidratos.ejemplos.map((g) => g.titulo)).toEqual(["Desayuno y merienda", "Almuerzo y cena"]);
    expect(hidratos.ejemplos[0].items).toContain("Pan integral o de salvado");
    expect(nutrienteDelPlato("carbohidratos", "ganar-masa-muscular").ejemplos[0].items).toContain("Pan");
  });

  it("frutas y verduras del desayuno van por separado", () => {
    const titulos = nutrienteDelPlato("verduras", "mantenimiento").ejemplos.map((g) => g.titulo);
    expect(titulos).toEqual(["Desayuno y merienda · Frutas", "Desayuno y merienda · Verduras", "Almuerzo y cena · Verduras"]);
  });

  it("sin ejemplos del objetivo para ese grupo, cae en los generales", () => {
    expect(nutrienteDelPlato("grasas", "descenso-de-peso").ejemplos).toEqual(nutriente("grasas").ejemplos);
    expect(nutrienteDelPlato("proteinas", "objetivo-inexistente").ejemplos).toEqual(nutriente("proteinas").ejemplos);
  });

  it("la quinoa está entre los hidratos", () => {
    expect(nutriente("hidratos").ejemplos.flatMap((g) => g.items)).toContain("Quinoa");
  });

  it("no toca los demás ejemplos ni el nutriente completo", () => {
    expect(nutrienteDelPlato("grasas").ejemplos).toEqual(nutriente("grasas").ejemplos);
    expect(nutriente("hidratos").ejemplos.flatMap((g) => g.items)).toContain(
      "Legumbres (lentejas, garbanzos, porotos, arvejas, soja)",
    );
  });
});
