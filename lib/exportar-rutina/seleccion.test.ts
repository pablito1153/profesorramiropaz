import { describe, expect, it } from "vitest";
import { nombreDesdeContentDisposition } from "./cliente";
import { alternarSemana, diasParaExportar, semanaInicial, semanasDe, type DiaSeleccionable } from "./seleccion";

const dias: DiaSeleccionable[] = [
  { id: "c", numeroSemana: 2, numeroDia: 1 },
  { id: "a", numeroSemana: 1, numeroDia: 1 },
  { id: "b", numeroSemana: 1, numeroDia: 2 },
  { id: "d", numeroSemana: 2, numeroDia: 2 },
];
const vacio = new Set<string>();

describe("diasParaExportar", () => {
  it("un día: el que está abierto", () => {
    expect(diasParaExportar({ alcance: "dia", dias, diaActualId: "b", semana: null, marcados: vacio })).toEqual(["b"]);
  });
  it("un día que no existe no exporta nada", () => {
    expect(diasParaExportar({ alcance: "dia", dias, diaActualId: "zzz", semana: null, marcados: vacio })).toEqual([]);
    expect(diasParaExportar({ alcance: "dia", dias, diaActualId: null, semana: null, marcados: vacio })).toEqual([]);
  });
  it("una semana: sus días, en orden del plan", () => {
    expect(diasParaExportar({ alcance: "semana", dias, diaActualId: null, semana: 2, marcados: vacio })).toEqual(["c", "d"]);
  });
  it("el período completo, ordenado por semana y día aunque lleguen mezclados", () => {
    expect(diasParaExportar({ alcance: "periodo", dias, diaActualId: null, semana: null, marcados: vacio })).toEqual(["a", "b", "c", "d"]);
  });
  it("personalizado: sólo los tildados, en orden del plan (no del clic)", () => {
    expect(diasParaExportar({ alcance: "personalizado", dias, diaActualId: null, semana: null, marcados: new Set(["d", "a"]) })).toEqual(["a", "d"]);
    expect(diasParaExportar({ alcance: "personalizado", dias, diaActualId: null, semana: null, marcados: vacio })).toEqual([]);
  });
  it("un período sin días no exporta nada", () => {
    expect(diasParaExportar({ alcance: "periodo", dias: [], diaActualId: null, semana: null, marcados: vacio })).toEqual([]);
  });
});

describe("semanas", () => {
  it("semanasDe: únicas y ordenadas", () => expect(semanasDe(dias)).toEqual([1, 2]));
  it("semanaInicial: la del día abierto, si no la primera, si no ninguna", () => {
    expect(semanaInicial(dias, "c")).toBe(2);
    expect(semanaInicial(dias, "zzz")).toBe(1);
    expect(semanaInicial([], null)).toBeNull();
  });
  it("alternarSemana tilda toda la semana, y si ya estaba entera la destilda", () => {
    const una = alternarSemana(dias, 1, vacio);
    expect([...una].sort()).toEqual(["a", "b"]);
    expect(alternarSemana(dias, 1, una).size).toBe(0);
  });
  it("alternarSemana con la semana a medias la completa", () => {
    expect([...alternarSemana(dias, 1, new Set(["a"]))].sort()).toEqual(["a", "b"]);
  });
});

describe("nombreDesdeContentDisposition", () => {
  it("lee el nombre con tildes", () => {
    const cab = `inline; filename*=UTF-8''${encodeURIComponent("Rutina - Marta Gómez - Semana 2.pdf")}`;
    expect(nombreDesdeContentDisposition(cab)).toBe("Rutina - Marta Gómez - Semana 2.pdf");
  });
  it("cae al nombre simple o al de respaldo", () => {
    expect(nombreDesdeContentDisposition('attachment; filename="a.pdf"')).toBe("a.pdf");
    expect(nombreDesdeContentDisposition(null)).toBe("Rutina.pdf");
  });
});
