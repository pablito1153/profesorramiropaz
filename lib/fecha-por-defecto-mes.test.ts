import { describe, expect, it } from "vitest";
import { fechaPorDefectoDelMes } from "./fecha";

/**
 * La fila para cargar un gasto o ingreso nuevo en Finanzas arranca con una
 * fecha del mes que se está mirando: si es el mes en curso, hoy; si no, el 1°,
 * para que lo cargado aparezca en esa misma planilla.
 */
describe("fechaPorDefectoDelMes", () => {
  const hoy = new Date(2026, 9, 2); // 2 de octubre de 2026

  it("en el mes en curso propone hoy", () => {
    expect(fechaPorDefectoDelMes(2026, 10, hoy)).toBe("2026-10-02");
  });

  it("en otro mes propone el primer día de ese mes", () => {
    expect(fechaPorDefectoDelMes(2026, 9, hoy)).toBe("2026-09-01");
    expect(fechaPorDefectoDelMes(2025, 10, hoy)).toBe("2025-10-01");
  });
});
