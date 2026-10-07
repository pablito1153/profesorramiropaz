import { describe, expect, it } from "vitest";
import {
  insertarFrase,
  moverRespuesta,
  normalizarRespuesta,
  ordenSiguiente,
  ordenarRespuestas,
  type RespuestaFrecuente,
} from "./respuestas-frecuentes";

const r = (id: string, orden: number, creadaEn = "2026-10-01T00:00:00Z"): RespuestaFrecuente => ({
  id,
  texto: id,
  orden,
  creadaEn,
});

describe("normalizarRespuesta", () => {
  it("recorta los espacios", () => expect(normalizarRespuesta("  Buenísimo  ")).toBe("Buenísimo"));
  it("vacía o solo espacios es null", () => {
    expect(normalizarRespuesta("")).toBeNull();
    expect(normalizarRespuesta("  \n ")).toBeNull();
  });
  it("300 entra, 301 no", () => {
    expect(normalizarRespuesta("a".repeat(300))).not.toBeNull();
    expect(normalizarRespuesta("a".repeat(301))).toBeNull();
  });
});

describe("ordenarRespuestas", () => {
  it("por orden y desempata por antigüedad sin tocar la original", () => {
    const entrada = [r("c", 2), r("b", 1, "2026-10-02T00:00:00Z"), r("a", 1, "2026-10-01T00:00:00Z")];
    expect(ordenarRespuestas(entrada).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(entrada[0].id).toBe("c");
  });
});

describe("moverRespuesta", () => {
  const lista = [r("a", 0), r("b", 1), r("c", 2)];
  it("sube una", () => {
    const res = moverRespuesta(lista, "b", "arriba");
    expect(res.map((x) => [x.id, x.orden])).toEqual([
      ["b", 0],
      ["a", 1],
      ["c", 2],
    ]);
  });
  it("baja una", () => {
    expect(moverRespuesta(lista, "b", "abajo").map((x) => x.id)).toEqual(["a", "c", "b"]);
  });
  it("en el borde no cambia", () => {
    expect(moverRespuesta(lista, "a", "arriba").map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(moverRespuesta(lista, "c", "abajo").map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("id inexistente no cambia y con empates renumera", () => {
    expect(moverRespuesta(lista, "z", "abajo").map((x) => x.id)).toEqual(["a", "b", "c"]);
    const empatadas = [r("a", 0, "2026-10-01T00:00:00Z"), r("b", 0, "2026-10-02T00:00:00Z")];
    expect(moverRespuesta(empatadas, "b", "arriba").map((x) => [x.id, x.orden])).toEqual([
      ["b", 0],
      ["a", 1],
    ]);
  });
});

describe("ordenSiguiente", () => {
  it("vacía es 0 y si no, sigue al mayor", () => {
    expect(ordenSiguiente([])).toBe(0);
    expect(ordenSiguiente([r("a", 4), r("b", 1)])).toBe(5);
  });
});

describe("insertarFrase", () => {
  it("en un cuadro vacío es la frase sola", () => expect(insertarFrase("", "Genial", 1000)).toBe("Genial"));
  it("si ya había texto, va en una línea nueva", () =>
    expect(insertarFrase("Hola \n", "Genial", 1000)).toBe("Hola\nGenial"));
  it("si no entra, deja el texto como estaba", () => expect(insertarFrase("abc", "defg", 5)).toBe("abc"));
});
