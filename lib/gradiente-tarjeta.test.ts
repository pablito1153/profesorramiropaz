import { describe, expect, it } from "vitest";
import { estiloGradienteTarjeta } from "./gradiente-tarjeta";

describe("estiloGradienteTarjeta", () => {
  it("reparte 4 bloques en 0%, 33%, 66% y 100%", () => {
    const x = (indice: number) => estiloGradienteTarjeta(indice, 4).backgroundImage.match(/circle at (\d+)%/)![1];
    expect(x(0)).toBe("0");
    expect(x(1)).toBe("33");
    expect(x(2)).toBe("67"); // Math.round(2/3 * 100)
    expect(x(3)).toBe("100");
  });

  it("centra un único bloque", () => {
    expect(estiloGradienteTarjeta(0, 1).backgroundImage).toContain("circle at 50%");
  });

  it("no se rompe si total es 0 (lista vacía)", () => {
    expect(() => estiloGradienteTarjeta(0, 0)).not.toThrow();
  });
});
