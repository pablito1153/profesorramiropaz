import { describe, expect, it } from "vitest";
import { DESCANSO_MAX, DESCANSO_MIN, DESCANSO_POR_DEFECTO, ajustarDescanso, descansoEfectivo, parsearDescanso } from "./descanso";

describe("descansoEfectivo", () => {
  it("sin valor propio es el de siempre (1:30)", () => {
    expect(DESCANSO_POR_DEFECTO).toBe(90);
    expect(descansoEfectivo(null)).toBe(90);
    expect(descansoEfectivo(undefined)).toBe(90);
  });

  it("con valor propio usa ése", () => {
    expect(descansoEfectivo(180)).toBe(180);
  });
});

describe("ajustarDescanso", () => {
  it("suma y resta de a 15 segundos partiendo del efectivo", () => {
    expect(ajustarDescanso(null, 1)).toBe(105);
    expect(ajustarDescanso(120, -1)).toBe(105);
  });

  it("no se pasa de los límites", () => {
    expect(ajustarDescanso(DESCANSO_MIN, -1)).toBe(DESCANSO_MIN);
    expect(ajustarDescanso(DESCANSO_MAX, 1)).toBe(DESCANSO_MAX);
  });

  it("volver al valor de siempre lo guarda como null", () => {
    expect(ajustarDescanso(105, -1)).toBeNull();
    expect(ajustarDescanso(75, 1)).toBeNull();
  });
});

describe("parsearDescanso", () => {
  it("si no vino, undefined (el guardado conserva lo que había)", () => {
    expect(parsearDescanso(undefined)).toBeUndefined();
  });

  it("null es el valor de siempre", () => {
    expect(parsearDescanso(null)).toBeNull();
  });

  it("un entero dentro del rango vale", () => {
    expect(parsearDescanso(180)).toBe(180);
  });

  it("fuera de rango o de otro tipo es inválido", () => {
    expect(parsearDescanso(5)).toBe("invalido");
    expect(parsearDescanso(601)).toBe("invalido");
    expect(parsearDescanso(90.5)).toBe("invalido");
    expect(parsearDescanso("90")).toBe("invalido");
  });
});
