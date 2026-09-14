import { describe, expect, it } from "vitest";
import { claseGradienteTarjeta } from "./gradiente-tarjeta";

/**
 * Sin Math.random(): estos componentes son de cliente, y un valor aleatorio
 * en cada render desincroniza servidor/hidratación. El hash tiene que dar
 * siempre la misma clase para el mismo id.
 */
describe("claseGradienteTarjeta", () => {
  it("es estable: el mismo id siempre da la misma variante", () => {
    const id = "bloque-abc-123";
    expect(claseGradienteTarjeta(id)).toBe(claseGradienteTarjeta(id));
  });

  it("da variantes distintas para ids distintos (no siempre la misma)", () => {
    const clases = new Set(
      ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => claseGradienteTarjeta(id)),
    );
    expect(clases.size).toBeGreaterThan(1);
  });

  it("siempre devuelve una clase bg-[radial-gradient(...)] no vacía", () => {
    expect(claseGradienteTarjeta("cualquier-id")).toMatch(/^bg-\[radial-gradient\(/);
  });
});
