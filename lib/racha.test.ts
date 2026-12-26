import { describe, expect, it } from "vitest";
import { rachaSemanal, topeDeDias } from "./racha";

// Lunes: 30/11, 7/12, 14/12 y 21/12 de 2026.
describe("rachaSemanal", () => {
  it("cuenta las semanas seguidas en las que llegó a la meta", () => {
    const fechas = ["2026-12-07", "2026-12-09", "2026-12-14", "2026-12-16", "2026-12-21", "2026-12-22"];
    expect(rachaSemanal(fechas, 2, "2026-12-22").racha).toBe(3);
  });

  it("la semana en curso sin completar no corta la racha", () => {
    expect(rachaSemanal(["2026-12-14", "2026-12-16", "2026-12-21"], 2, "2026-12-21").racha).toBe(1);
  });

  it("una semana floja la corta", () => {
    const fechas = ["2026-11-30", "2026-12-02", "2026-12-07", "2026-12-14", "2026-12-16"];
    expect(rachaSemanal(fechas, 2, "2026-12-21").racha).toBe(1);
  });

  it("dos rutinas el mismo día cuentan como un día", () => {
    expect(rachaSemanal(["2026-12-14", "2026-12-14"], 2, "2026-12-21").racha).toBe(0);
  });

  it("sin meta alcanza con un día, y las semanas van de la más vieja a la actual", () => {
    const { racha, semanas } = rachaSemanal(["2026-12-16", "2026-12-21"], null, "2026-12-21", 3);
    expect(racha).toBe(2);
    expect(semanas).toEqual([
      { desde: "2026-12-07", dias: 0, cumplida: false },
      { desde: "2026-12-14", dias: 1, cumplida: true },
      { desde: "2026-12-21", dias: 1, cumplida: true },
    ]);
  });
});

describe("topeDeDias", () => {
  const semanas = (...dias: number[]) => dias.map((n) => ({ desde: "2026-12-21", dias: n, cumplida: false }));

  it("usa la semana con más días, o la meta si es más alta", () => {
    expect(topeDeDias(semanas(2, 6, 1), 3)).toBe(6);
    expect(topeDeDias(semanas(2, 1), 5)).toBe(5);
  });

  it("no baja de 3, para que un solo entreno no llene la barra", () => {
    expect(topeDeDias(semanas(0, 1), null)).toBe(3);
    expect(topeDeDias([], null)).toBe(3);
  });
});
