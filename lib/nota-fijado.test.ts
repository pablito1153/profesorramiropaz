import { describe, expect, it } from "vitest";
import { COLORES_NOTA, LARGO_MAXIMO_NOTA_FIJADO, aColorNota, normalizarNotaFijado } from "./nota-fijado";

describe("normalizarNotaFijado", () => {
  it("recorta los bordes", () => {
    expect(normalizarNotaFijado("  Falta cargar los días 3 y 4  ")).toEqual({
      ok: true,
      valor: "Falta cargar los días 3 y 4",
    });
  });
  it("vacío o solo espacios pasa a null (borra la nota)", () => {
    expect(normalizarNotaFijado("")).toEqual({ ok: true, valor: null });
    expect(normalizarNotaFijado(" \n\t ")).toEqual({ ok: true, valor: null });
  });
  it("acepta exactamente el tope y rechaza uno más", () => {
    expect(normalizarNotaFijado("a".repeat(LARGO_MAXIMO_NOTA_FIJADO)).ok).toBe(true);
    expect(normalizarNotaFijado("a".repeat(LARGO_MAXIMO_NOTA_FIJADO + 1)).ok).toBe(false);
  });
  it("cuenta caracteres y no unidades UTF-16", () => {
    expect(normalizarNotaFijado("💪".repeat(LARGO_MAXIMO_NOTA_FIJADO)).ok).toBe(true);
    expect(normalizarNotaFijado("💪".repeat(LARGO_MAXIMO_NOTA_FIJADO + 1)).ok).toBe(false);
  });
  it("no toca el HTML: se guarda tal cual y se muestra como texto", () => {
    expect(normalizarNotaFijado("<b>hola</b>")).toEqual({ ok: true, valor: "<b>hola</b>" });
  });
});

describe("aColorNota", () => {
  it("acepta los cuatro colores del semáforo", () => {
    for (const color of COLORES_NOTA) expect(aColorNota(color)).toBe(color);
  });

  it("cualquier otra cosa es sin color", () => {
    expect(aColorNota("azul")).toBeNull();
    expect(aColorNota(null)).toBeNull();
    expect(aColorNota(undefined)).toBeNull();
    expect(aColorNota("")).toBeNull();
  });
});
