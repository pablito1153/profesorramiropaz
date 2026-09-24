import { describe, expect, it } from "vitest";
import { calcularImc, clasificarImc, formatearDecimal, medicionEnRango, posicionEnBarra } from "./imc";

describe("calcularImc", () => {
  it("calcula el ejemplo de referencia (87kg, 183cm → 25,98)", () => {
    expect(calcularImc(87, 183)).toBeCloseTo(25.98, 2);
  });
});

describe("clasificarImc", () => {
  it("clasifica bajo peso por debajo de 18,5", () => {
    expect(clasificarImc(18.4).categoria).toBe("bajo_peso");
  });

  it("18,5 exacto ya es rango saludable, no bajo peso", () => {
    expect(clasificarImc(18.5).categoria).toBe("saludable");
  });

  it("24,9 sigue siendo saludable", () => {
    expect(clasificarImc(24.9).categoria).toBe("saludable");
  });

  it("25 exacto ya es sobrepeso", () => {
    expect(clasificarImc(25).categoria).toBe("sobrepeso");
  });

  it("29,9 sigue siendo sobrepeso", () => {
    expect(clasificarImc(29.9).categoria).toBe("sobrepeso");
  });

  it("30 exacto ya es obesidad", () => {
    expect(clasificarImc(30).categoria).toBe("obesidad");
  });

  it("un IMC extremadamente alto sigue clasificando como obesidad", () => {
    expect(clasificarImc(70).categoria).toBe("obesidad");
  });
});

describe("posicionEnBarra", () => {
  it("clampea valores por debajo del dominio visual a 0%", () => {
    expect(posicionEnBarra(5)).toBe(0);
  });

  it("clampea valores por encima del dominio visual a 100%", () => {
    expect(posicionEnBarra(90)).toBe(100);
  });

  it("ubica el centro del dominio (27,5) en el medio de la barra", () => {
    expect(posicionEnBarra(27.5)).toBeCloseTo(50, 5);
  });
});

describe("formatearDecimal", () => {
  it("usa coma decimal con un solo decimal por defecto", () => {
    expect(formatearDecimal(25.98)).toBe("26,0");
  });

  it("redondea igual que toFixed", () => {
    expect(formatearDecimal(87)).toBe("87,0");
  });
});

describe("medicionEnRango", () => {
  it("acepta una medición normal y los bordes del rango", () => {
    expect(medicionEnRango(87, 183)).toBe(true);
    expect(medicionEnRango(20, 90)).toBe(true);
    expect(medicionEnRango(400, 250)).toBe(true);
  });

  it("rechaza la altura en metros y los tipeos", () => {
    expect(medicionEnRango(87, 1.83)).toBe(false);
    expect(medicionEnRango(0, 183)).toBe(false);
    expect(medicionEnRango(7000, 183)).toBe(false);
    expect(medicionEnRango(Number.NaN, 183)).toBe(false);
  });
});
