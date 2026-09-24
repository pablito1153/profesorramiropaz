import { describe, expect, it } from "vitest";
import { formatearNumero, leerIngredientesFormulario, textoCantidad } from "./ingredientes";

describe("formatearNumero", () => {
  it("usa coma decimal y hasta 2 decimales", () => {
    expect(formatearNumero(0.5)).toBe("0,5");
    expect(formatearNumero(1 / 3)).toBe("0,33");
    expect(formatearNumero(1250)).toBe("1250");
  });
});

describe("textoCantidad", () => {
  it("arma cantidad + unidad", () => {
    expect(textoCantidad(200, "g")).toBe("200 g");
    expect(textoCantidad(2, "unidad")).toBe("2 unid.");
    expect(textoCantidad(1, "taza")).toBe("1 taza");
    expect(textoCantidad(2, "taza")).toBe("2 tazas");
    expect(textoCantidad(1.5, "cda")).toBe("1,5 cda.");
  });

  it("a gusto no lleva número y sin datos devuelve null", () => {
    expect(textoCantidad(null, "a_gusto")).toBe("a gusto");
    expect(textoCantidad(null, null)).toBeNull();
  });
});

describe("leerIngredientesFormulario", () => {
  it("acepta coma decimal y descarta filas vacías", () => {
    expect(
      leerIngredientesFormulario([
        { nombre: " Avena ", cantidad: "0,5", unidad: "taza" },
        { nombre: "", cantidad: "", unidad: "" },
        { nombre: "Sal", cantidad: "", unidad: "a_gusto" },
        { nombre: "Pechuga", cantidad: "", unidad: "" },
      ]),
    ).toEqual({
      ok: true,
      ingredientes: [
        { nombre: "Avena", cantidad: 0.5, unidad: "taza" },
        { nombre: "Sal", cantidad: null, unidad: "a_gusto" },
        { nombre: "Pechuga", cantidad: null, unidad: null },
      ],
    });
  });

  it("sigue aceptando strings sueltos (sugerencias, formato viejo)", () => {
    expect(leerIngredientesFormulario(["Huevo"])).toEqual({
      ok: true,
      ingredientes: [{ nombre: "Huevo", cantidad: null, unidad: null }],
    });
  });

  it("a gusto ignora la cantidad", () => {
    expect(leerIngredientesFormulario([{ nombre: "Sal", cantidad: "3", unidad: "a_gusto" }])).toEqual({
      ok: true,
      ingredientes: [{ nombre: "Sal", cantidad: null, unidad: "a_gusto" }],
    });
  });

  it("rechaza cantidad sin unidad, unidad sin cantidad, cantidad inválida y fila sin nombre", () => {
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "40", unidad: "" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "-2", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "abc", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "", cantidad: "40", unidad: "g" }]).ok).toBe(false);
    expect(leerIngredientesFormulario([{ nombre: "Avena", cantidad: "1", unidad: "puñado" }]).ok).toBe(false);
  });

  it("devuelve una lista vacía si no le llega un array", () => {
    expect(leerIngredientesFormulario("basura")).toEqual({ ok: true, ingredientes: [] });
  });
});
