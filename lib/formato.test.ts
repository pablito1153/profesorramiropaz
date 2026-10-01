import { describe, expect, it } from "vitest";
import { formatearPesos, formatearPesosCorto } from "./formato";

describe("formatearPesos", () => {
  it("separa los miles y marca los montos que faltan con un guion", () => {
    expect(formatearPesos(505000)).toBe("$505.000");
    expect(formatearPesos(null)).toBe("—");
  });

  it("un monto negativo lleva el signo antes del peso", () => {
    expect(formatearPesos(-50000)).toBe("-$50.000");
  });
});

describe("formatearPesosCorto", () => {
  it("hasta mil va entero", () => {
    expect(formatearPesosCorto(0)).toBe("$0");
    expect(formatearPesosCorto(950)).toBe("$950");
  });

  it("miles en 'mil', con un decimal sólo si hace falta", () => {
    expect(formatearPesosCorto(14000)).toBe("$14 mil");
    expect(formatearPesosCorto(325500)).toBe("$325,5 mil");
    expect(formatearPesosCorto(505000)).toBe("$505 mil");
  });

  it("millones en 'M'", () => {
    expect(formatearPesosCorto(1000000)).toBe("$1 M");
    expect(formatearPesosCorto(1250000)).toBe("$1,3 M");
  });

  it("los negativos llevan el signo adelante", () => {
    expect(formatearPesosCorto(-50000)).toBe("-$50 mil");
  });
});
