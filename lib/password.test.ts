import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { generarPassword, obtenerErrorPassword } from "./password";

describe("contraseñas", () => {
  it("genera claves temporales con al menos una letra y un número", () => {
    for (let i = 0; i < 100; i++) {
      const password = generarPassword();

      expect(password).toHaveLength(10);
      expect(password).toMatch(/[A-Za-z]/);
      expect(password).toMatch(/[0-9]/);
      expect(obtenerErrorPassword(password)).toBeNull();
    }
  });

  it("rechaza claves cortas o sin ambas categorías", () => {
    expect(obtenerErrorPassword("abc123")).toContain("8 caracteres");
    expect(obtenerErrorPassword("abcdefgh")).toContain("una letra y un número");
    expect(obtenerErrorPassword("23456789")).toContain("una letra y un número");
  });

  it("acepta claves de ocho caracteres con letras y números", () => {
    expect(obtenerErrorPassword("abcdefg2")).toBeNull();
  });

  it("no genera claves por debajo del mínimo de la app", () => {
    expect(() => generarPassword(7)).toThrow(RangeError);
  });
});
