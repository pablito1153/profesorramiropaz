import { describe, expect, it } from "vitest";
import { parsearSemanaCopiada } from "./semana-copiada";

describe("parsearSemanaCopiada", () => {
  const valida = { alumnoId: "a1", alumnoNombre: "Juan", numeroSemana: 2, diaIds: ["d1", "d2"] };

  it("lee una semana bien guardada", () => {
    expect(parsearSemanaCopiada(JSON.stringify(valida))).toEqual(valida);
  });

  it("nada guardado o JSON roto = nada copiado", () => {
    expect(parsearSemanaCopiada(null)).toBeNull();
    expect(parsearSemanaCopiada("{roto")).toBeNull();
  });

  it("rechaza formas incompletas", () => {
    expect(parsearSemanaCopiada(JSON.stringify({ ...valida, diaIds: [] }))).toBeNull();
    expect(parsearSemanaCopiada(JSON.stringify({ ...valida, numeroSemana: 1.5 }))).toBeNull();
    expect(parsearSemanaCopiada(JSON.stringify({ ...valida, alumnoId: "" }))).toBeNull();
    expect(parsearSemanaCopiada(JSON.stringify({ ...valida, diaIds: ["d1", 3] }))).toBeNull();
  });
});
