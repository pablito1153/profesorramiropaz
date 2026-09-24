import { describe, expect, it } from "vitest";
import { fraccionRestante, tonoDelReloj } from "./reloj-visual";

describe("tonoDelReloj", () => {
  it("corriendo con tiempo de sobra usa el tono base", () => {
    expect(tonoDelReloj({ fase: "corriendo", pausado: false, segundosRestantes: 40 })).toBe("base");
  });

  it("los últimos 3 segundos del tramo pasan a urgente", () => {
    for (const s of [3, 2, 1]) {
      expect(tonoDelReloj({ fase: "corriendo", pausado: false, segundosRestantes: s })).toBe("urgente");
    }
    expect(tonoDelReloj({ fase: "corriendo", pausado: false, segundosRestantes: 4 })).toBe("base");
  });

  it("pausado gana sobre urgente", () => {
    expect(tonoDelReloj({ fase: "corriendo", pausado: true, segundosRestantes: 2 })).toBe("pausa");
  });

  it("terminado es listo aunque esté pausado", () => {
    expect(tonoDelReloj({ fase: "terminado", pausado: true, segundosRestantes: 0 })).toBe("listo");
  });

  it("la cuenta regresiva usa el tono base", () => {
    expect(tonoDelReloj({ fase: "cuenta", pausado: false, segundosRestantes: 2 })).toBe("base");
  });
});

describe("fraccionRestante", () => {
  it("es lo que queda sobre el total", () => {
    expect(fraccionRestante(30_000, 60_000)).toBe(0.5);
  });

  it("queda entre 0 y 1", () => {
    expect(fraccionRestante(-5, 60_000)).toBe(0);
    expect(fraccionRestante(90_000, 60_000)).toBe(1);
  });

  it("sin total no hay nada que mostrar", () => {
    expect(fraccionRestante(1000, 0)).toBe(0);
  });
});
