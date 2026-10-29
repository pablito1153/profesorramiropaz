import { describe, expect, it } from "vitest";
import { LARGO_MAXIMO_NOMBRE_LISTA, nombreRepetido, normalizarNombreLista } from "./nombre-lista-alumnos";

describe("normalizarNombreLista", () => {
  it("recorta bordes y junta espacios", () => {
    expect(normalizarNombreLista("  Por   terminar ")).toEqual({ ok: true, valor: "Por terminar" });
  });

  it("rechaza el nombre vacío", () => {
    expect(normalizarNombreLista("   ").ok).toBe(false);
  });

  it("acepta justo el tope y rechaza uno más", () => {
    expect(normalizarNombreLista("a".repeat(LARGO_MAXIMO_NOMBRE_LISTA)).ok).toBe(true);
    expect(normalizarNombreLista("a".repeat(LARGO_MAXIMO_NOMBRE_LISTA + 1)).ok).toBe(false);
  });
});

describe("nombreRepetido", () => {
  const listas = [{ id: "1", nombre: "Por terminar" }];

  it("compara sin mayúsculas", () => {
    expect(nombreRepetido("por TERMINAR", listas)).toBe(true);
    expect(nombreRepetido("Llamar", listas)).toBe(false);
  });

  it("al renombrar no choca consigo misma", () => {
    expect(nombreRepetido("Por terminar", listas, "1")).toBe(false);
  });
});
