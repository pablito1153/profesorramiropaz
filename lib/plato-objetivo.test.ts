import { describe, expect, it } from "vitest";
import { PLATOS, platoDeObjetivo, porcionesConAngulos, textoFraccion } from "./plato-objetivo";

describe("PLATOS", () => {
  it("cada plato reparte el plato entero", () => {
    for (const [slug, porciones] of Object.entries(PLATOS)) {
      const total = porciones.reduce((suma, p) => suma + p.fraccion, 0);
      expect(total, slug).toBeCloseTo(1, 9);
    }
  });

  it("Suplementación y objetivos desconocidos no tienen plato", () => {
    expect(platoDeObjetivo("suplementacion")).toBeNull();
    expect(platoDeObjetivo("no-existe")).toBeNull();
    expect(platoDeObjetivo("bajar-de-peso")).not.toBeNull();
  });
});

describe("porcionesConAngulos", () => {
  it("centra la primera porción arriba y cierra el círculo", () => {
    const porciones = porcionesConAngulos([
      { grupo: "proteinas", fraccion: 0.5 },
      { grupo: "verduras", fraccion: 0.25 },
      { grupo: "carbohidratos", fraccion: 0.25 },
    ]);
    expect(porciones[0]).toMatchObject({ desde: -90, hasta: 90, medio: 0 });
    expect(porciones[1]).toMatchObject({ desde: 90, hasta: 180 });
    expect(porciones[2]).toMatchObject({ desde: 180, hasta: 270, medio: 225 });
  });

  it("con tercios también arranca centrado arriba", () => {
    const porciones = porcionesConAngulos([
      { grupo: "proteinas", fraccion: 1 / 3 },
      { grupo: "carbohidratos", fraccion: 1 / 3 },
      { grupo: "verduras", fraccion: 1 / 3 },
    ]);
    expect(porciones[0].desde).toBeCloseTo(-60);
    expect(porciones[0].medio).toBeCloseTo(0);
    expect(porciones[2].hasta).toBeCloseTo(300);
  });
});

describe("textoFraccion", () => {
  it("usa fracciones comunes y cae en porcentaje si no hay una", () => {
    expect(textoFraccion(0.5)).toBe("½");
    expect(textoFraccion(0.25)).toBe("¼");
    expect(textoFraccion(1 / 3)).toBe("⅓");
    expect(textoFraccion(0.4)).toBe("40%");
  });
});
