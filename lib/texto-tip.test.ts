import { describe, expect, it } from "vitest";
import { parsearTextoTip } from "./texto-tip";

describe("parsearTextoTip", () => {
  it("un texto corrido queda como un solo párrafo, igual que antes", () => {
    expect(parsearTextoTip("Tomá agua durante todo el día.")).toEqual([
      { tipo: "parrafo", etiqueta: null, texto: "Tomá agua durante todo el día." },
    ]);
  });

  it("cada renglón es un párrafo y los renglones vacíos se ignoran", () => {
    expect(parsearTextoTip("Uno.\n\nDos.")).toEqual([
      { tipo: "parrafo", etiqueta: null, texto: "Uno." },
      { tipo: "parrafo", etiqueta: null, texto: "Dos." },
    ]);
  });

  it("junta los ítems consecutivos en una lista, con guion o con viñeta", () => {
    expect(parsearTextoTip("Algunas opciones:\n- 1 fruta\n• 1 barrita de cereal\nListo.")).toEqual([
      { tipo: "subtitulo", texto: "Algunas opciones" },
      { tipo: "lista", items: ["1 fruta", "1 barrita de cereal"] },
      { tipo: "parrafo", etiqueta: null, texto: "Listo." },
    ]);
  });

  it("marca la etiqueta corta de un párrafo", () => {
    expect(parsearTextoTip("Tip: priorizá preparaciones simples.")).toEqual([
      { tipo: "parrafo", etiqueta: "Tip", texto: "priorizá preparaciones simples." },
    ]);
  });

  it("no confunde una oración larga con dos puntos con una etiqueta", () => {
    const texto = "Después de entrenar, procurá realizar una comida completa: proteínas e hidratos.";
    expect(parsearTextoTip(texto)).toEqual([{ tipo: "parrafo", etiqueta: null, texto }]);
  });

  it("acepta saltos de línea de Windows", () => {
    expect(parsearTextoTip("- a\r\n- b")).toEqual([{ tipo: "lista", items: ["a", "b"] }]);
  });
});
