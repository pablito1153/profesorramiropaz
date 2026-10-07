import { describe, expect, it } from "vitest";
import { LARGO_MAXIMO_MENSAJE_PREVIO, mensajePrevioVisible, normalizarMensajePrevio } from "./mensaje-previo";

describe("normalizarMensajePrevio", () => {
  it("recorta los bordes y conserva los saltos de línea del medio", () => {
    expect(normalizarMensajePrevio("  Hoy:\n\ncalentá bien  ")).toEqual({ ok: true, valor: "Hoy:\n\ncalentá bien" });
  });
  it("vacío o solo espacios pasa a null", () => {
    expect(normalizarMensajePrevio("")).toEqual({ ok: true, valor: null });
    expect(normalizarMensajePrevio(" \n\t ")).toEqual({ ok: true, valor: null });
  });
  it("acepta exactamente el tope y rechaza uno más", () => {
    expect(normalizarMensajePrevio("a".repeat(LARGO_MAXIMO_MENSAJE_PREVIO)).ok).toBe(true);
    expect(normalizarMensajePrevio("a".repeat(LARGO_MAXIMO_MENSAJE_PREVIO + 1)).ok).toBe(false);
  });
  it("cuenta caracteres y no unidades UTF-16", () => {
    expect(normalizarMensajePrevio("💪".repeat(LARGO_MAXIMO_MENSAJE_PREVIO)).ok).toBe(true);
  });
  it("no toca el HTML: se guarda tal cual y se muestra como texto", () => {
    expect(normalizarMensajePrevio("<script>alert(1)</script>")).toEqual({ ok: true, valor: "<script>alert(1)</script>" });
  });
});

describe("mensajePrevioVisible", () => {
  it("sin mensaje no hay tarjeta", () => {
    expect(mensajePrevioVisible(null, false)).toBeNull();
    expect(mensajePrevioVisible(undefined, false)).toBeNull();
    expect(mensajePrevioVisible("  ", false)).toBeNull();
  });
  it("con el día completado deja de mostrarse", () => {
    expect(mensajePrevioVisible("Hola", true)).toBeNull();
  });
  it("con mensaje y día pendiente lo devuelve", () => {
    expect(mensajePrevioVisible("Hola", false)).toBe("Hola");
  });
});
