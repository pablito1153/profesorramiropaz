import { describe, expect, it } from "vitest";
import { PLATOS, platoDeObjetivo, porcionesConAngulos } from "./plato-objetivo";

describe("PLATOS", () => {
  it("cada opción de plato suma 100% con porcentajes enteros y sin grupos repetidos", () => {
    for (const [slug, opciones] of Object.entries(PLATOS)) {
      expect(opciones.length, slug).toBeGreaterThan(0);
      for (const { nombre, porciones } of opciones) {
        expect(porciones.reduce((suma, p) => suma + p.porcentaje, 0), `${slug} ${nombre}`).toBe(100);
        for (const p of porciones) expect(Number.isInteger(p.porcentaje), `${slug} ${p.grupo}`).toBe(true);
        expect(new Set(porciones.map((p) => p.grupo)).size, `${slug} ${nombre}`).toBe(porciones.length);
      }
    }
  });

  it("Descenso de peso tiene las dos opciones de la nutricionista", () => {
    expect(platoDeObjetivo("descenso-de-peso")?.map((o) => o.nombre)).toEqual(["Opción 1", "Opción 2"]);
  });

  it("Suplementación y objetivos desconocidos no tienen plato", () => {
    expect(platoDeObjetivo("suplementacion")).toBeNull();
    expect(platoDeObjetivo("no-existe")).toBeNull();
    expect(platoDeObjetivo("descenso-de-peso")).not.toBeNull();
  });
});

describe("porcionesConAngulos", () => {
  it("centra la primera porción arriba y cierra el círculo", () => {
    const porciones = porcionesConAngulos([
      { grupo: "proteinas", porcentaje: 50 },
      { grupo: "verduras", porcentaje: 25 },
      { grupo: "carbohidratos", porcentaje: 25 },
    ]);
    expect(porciones[0]).toMatchObject({ desde: -90, hasta: 90, medio: 0 });
    expect(porciones[1]).toMatchObject({ desde: 90, hasta: 180 });
    expect(porciones[2]).toMatchObject({ desde: 180, hasta: 270, medio: 225 });
  });

  it("con porciones desparejas también arranca centrado arriba y cierra en 360°", () => {
    const porciones = porcionesConAngulos([
      { grupo: "proteinas", porcentaje: 34 },
      { grupo: "carbohidratos", porcentaje: 33 },
      { grupo: "verduras", porcentaje: 33 },
    ]);
    expect(porciones[0].medio).toBeCloseTo(0);
    expect(porciones[2].hasta - porciones[0].desde).toBeCloseTo(360);
  });
});
