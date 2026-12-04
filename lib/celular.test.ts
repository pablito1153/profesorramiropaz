import { describe, expect, it } from "vitest";
import { normalizarCelular } from "./celular";

describe("normalizarCelular", () => {
  it("acepta 10 dígitos con espacios, guiones o paréntesis", () => {
    expect(normalizarCelular("3525 412345")).toBe("3525412345");
    expect(normalizarCelular("3525-41-2345")).toBe("3525412345");
    expect(normalizarCelular("(3525) 412345")).toBe("3525412345");
  });

  it("saca el prefijo internacional y el 9", () => {
    expect(normalizarCelular("+54 9 3525 41-2345")).toBe("3525412345");
    expect(normalizarCelular("5493525412345")).toBe("3525412345");
    expect(normalizarCelular("543525412345")).toBe("3525412345");
  });

  it("saca el 0 de larga distancia", () => {
    expect(normalizarCelular("03525 412345")).toBe("3525412345");
  });

  it("rechaza lo que no llega a 10 dígitos con característica", () => {
    expect(normalizarCelular("15 412345")).toBeNull();
    expect(normalizarCelular("412345")).toBeNull();
    expect(normalizarCelular("")).toBeNull();
    expect(normalizarCelular("35254123456")).toBeNull();
  });
});
