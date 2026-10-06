import { describe, expect, it } from "vitest";
import { leerDecimal, normalizarDecimal } from "./numero";

describe("normalizarDecimal", () => {
  it("cambia la coma por punto", () => {
    expect(normalizarDecimal("62,5")).toBe("62.5");
  });

  it("deja pasar el punto", () => {
    expect(normalizarDecimal("62.5")).toBe("62.5");
  });

  it("conserva lo que está a medio escribir", () => {
    expect(normalizarDecimal("")).toBe("");
    expect(normalizarDecimal("62,")).toBe("62.");
    expect(normalizarDecimal(",5")).toBe(".5");
  });

  it("deja un solo separador", () => {
    expect(normalizarDecimal("6,2.5")).toBe("6.25");
    expect(normalizarDecimal("1.2.3,4")).toBe("1.234");
  });

  it("saca lo que no es número", () => {
    expect(normalizarDecimal("62kg")).toBe("62");
    expect(normalizarDecimal("-5")).toBe("5");
    expect(normalizarDecimal("1e3")).toBe("13");
  });
});

describe("leerDecimal", () => {
  it("lee coma y punto", () => {
    expect(leerDecimal("62,5")).toBe(62.5);
    expect(leerDecimal("62.5")).toBe(62.5);
    expect(leerDecimal(" 80 ")).toBe(80);
    expect(leerDecimal("62.")).toBe(62);
    expect(leerDecimal(".5")).toBe(0.5);
  });

  it("vacío es null", () => {
    expect(leerDecimal("")).toBeNull();
    expect(leerDecimal("  ")).toBeNull();
    expect(leerDecimal(null)).toBeNull();
    expect(leerDecimal(undefined)).toBeNull();
  });

  it("lo inválido es NaN", () => {
    expect(leerDecimal("abc")).toBeNaN();
    expect(leerDecimal("1,2,3")).toBeNaN();
    expect(leerDecimal("-5")).toBeNaN();
    expect(leerDecimal("1e3")).toBeNaN();
  });
});
