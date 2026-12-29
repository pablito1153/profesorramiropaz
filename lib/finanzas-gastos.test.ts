import { describe, expect, it } from "vitest";
import { etiquetaCategoriaGasto, validarNombreCategoria, type CategoriaPropia } from "./finanzas-gastos";

const PROPIAS: CategoriaPropia[] = [
  { id: "c1", nombre: "Ocio", archivada: false },
  { id: "c2", nombre: "Mercadería", archivada: true },
];

describe("etiquetaCategoriaGasto", () => {
  it("nombra las fijas, las propias y las propias ya sacadas", () => {
    expect(etiquetaCategoriaGasto("auto", PROPIAS)).toBe("Auto y seguro");
    expect(etiquetaCategoriaGasto("c1", PROPIAS)).toBe("Ocio");
    expect(etiquetaCategoriaGasto("c2", PROPIAS)).toBe("Mercadería");
  });
});

describe("validarNombreCategoria", () => {
  it("limpia los espacios", () => {
    expect(validarNombreCategoria("  Comida   afuera ", PROPIAS)).toEqual({ ok: true, nombre: "Comida afuera" });
  });

  it("rechaza vacío, muy largo y repetidas sin mirar mayúsculas ni acentos", () => {
    for (const nombre of ["  ", "x".repeat(41), "impuestos", "ALQUILER", "ócio"]) {
      expect(validarNombreCategoria(nombre, PROPIAS).ok).toBe(false);
    }
  });

  it("al crear, una sacada se puede recuperar; al renombrar, avisa", () => {
    expect(validarNombreCategoria("mercaderia", PROPIAS).ok).toBe(true);
    expect(validarNombreCategoria("mercaderia", PROPIAS, "c1").ok).toBe(false);
  });

  it("al renombrar no choca consigo misma", () => {
    expect(validarNombreCategoria("OCIO", PROPIAS, "c1")).toEqual({ ok: true, nombre: "OCIO" });
  });
});
