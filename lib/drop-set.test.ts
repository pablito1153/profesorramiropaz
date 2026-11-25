import { describe, expect, it } from "vitest";
import {
  agruparPorSerie,
  bajadasPorDefecto,
  bajadasValidas,
  cantidadDeSeries,
  conBajadaCambiada,
  conCantidadDeBajadas,
  parsearBajadasPayload,
} from "./drop-set";
import { aplicaProgresionSemanal, formatearObjetivo, formatearRepeticiones } from "./repeticiones";
import { resumenSesion } from "./progreso";

describe("bajadas", () => {
  it("acepta de 2 a 6 enteros positivos", () => {
    expect(bajadasValidas("8-6-10")).toBe(true);
    expect(bajadasValidas("8-6")).toBe(true);
    expect(bajadasValidas("1-1-1-1-1-1")).toBe(true);
    expect(bajadasValidas("8")).toBe(false);
    expect(bajadasValidas("1-1-1-1-1-1-1")).toBe(false);
    expect(bajadasValidas("8-0-10")).toBe(false);
    expect(bajadasValidas("8--6")).toBe(false);
  });

  it("arranca con tres bajadas iguales a la primera serie", () => {
    expect(bajadasPorDefecto(8)).toBe("8-8-8");
    expect(bajadasPorDefecto(0)).toBe("10-10-10");
  });

  it("edita una bajada y cambia la cantidad entre 2 y 6", () => {
    expect(conBajadaCambiada("8-8-8", 1, 6)).toBe("8-6-8");
    expect(conCantidadDeBajadas("8-6", 3)).toBe("8-6-6");
    expect(conCantidadDeBajadas("8-6-10", 1)).toBe("8-6");
    expect(conCantidadDeBajadas("1-2-3-4-5-6", 7)).toBe("1-2-3-4-5-6");
  });

  it("valida lo que llega en el payload", () => {
    expect(parsearBajadasPayload(undefined)).toBeUndefined();
    expect(parsearBajadasPayload(null)).toBeNull();
    expect(parsearBajadasPayload("")).toBeNull();
    expect(parsearBajadasPayload("8-6-10")).toBe("8-6-10");
    expect(parsearBajadasPayload("8")).toBe("invalido");
    expect(parsearBajadasPayload(86)).toBe("invalido");
  });
});

describe("formato del drop set", () => {
  it("muestra las bajadas en lugar de las repeticiones", () => {
    expect(formatearRepeticiones(3, "10", { bajadas: "8-6-10" })).toBe("3x drop set (8 → 6 → 10)");
    expect(formatearRepeticiones(2, "10", { bajadas: "8-6", porLado: true })).toBe("2x drop set (8 → 6)x2");
    expect(formatearRepeticiones(3, "10", { bajadas: "8-6-10", alFallo: true })).toBe("3x drop set (3 bajadas al fallo)");
  });

  it("en palabras para el alumno", () => {
    expect(formatearObjetivo(1, "10", { bajadas: "8-6-10" })).toBe("1 serie en drop set: 8 → 6 → 10");
    expect(formatearObjetivo(3, "10", { bajadas: "8-6", alFallo: true })).toBe(
      "3 series en drop set: 2 bajadas, cada una al fallo",
    );
  });

  it("sin bajadas no cambia nada", () => {
    expect(formatearRepeticiones(4, "10", { bajadas: null })).toBe("4x10");
  });

  it("no tiene progresión semanal", () => {
    expect(
      aplicaProgresionSemanal({ tipoMedida: "repeticiones", alFallo: false, cronometrado: false, bajadas: "8-6" }),
    ).toBe(false);
  });
});

describe("series registradas con bajadas", () => {
  const filas = [
    { numeroSerie: 2, bajada: 1, peso: 50, repeticiones: 7 },
    { numeroSerie: 1, bajada: 2, peso: 40, repeticiones: 6 },
    { numeroSerie: 1, bajada: 1, peso: 50, repeticiones: 8 },
    { numeroSerie: 2, bajada: 2, peso: 40, repeticiones: 5 },
  ];

  it("agrupa por serie y ordena las bajadas", () => {
    const grupos = agruparPorSerie(filas);
    expect(grupos.map((g) => g.numeroSerie)).toEqual([1, 2]);
    expect(grupos[0].tramos.map((t) => t.bajada)).toEqual([1, 2]);
  });

  it("una serie normal queda como grupo de una fila", () => {
    const grupos = agruparPorSerie([{ numeroSerie: 1, peso: 20, repeticiones: 10 }]);
    expect(grupos).toEqual([{ numeroSerie: 1, tramos: [{ numeroSerie: 1, peso: 20, repeticiones: 10 }] }]);
  });

  it("las bajadas cuentan como una serie, pero suman volumen", () => {
    expect(cantidadDeSeries(filas)).toBe(2);
    const resumen = resumenSesion(
      [{ ejercicioId: "x", nombre: "X", rpe: null, tipoMedida: "repeticiones", series: filas }],
      new Set(),
    );
    expect(resumen.series).toBe(2);
    expect(resumen.seriesConPeso).toBe(2);
    expect(resumen.volumenKg).toBe(50 * 8 + 40 * 6 + 50 * 7 + 40 * 5);
  });
});
