import { describe, expect, it } from "vitest";
import {
  FICHAS,
  alternarFicha,
  dolorPrimero,
  hayDolor,
  leerFicha,
  leerFichasDeDatos,
  textoMolestia,
  textoOtrasFichas,
} from "./fichas";

describe("fichas", () => {
  it("tiene las cuatro etiquetas en rioplatense", () => {
    expect(FICHAS.map((f) => f.etiqueta)).toEqual(["Me dolió", "Muy pesado", "Muy liviano", "No pude terminar"]);
  });

  it("leerFicha acepta solo valores válidos", () => {
    expect(leerFicha("dolor")).toBe("dolor");
    expect(leerFicha("cualquiera")).toBeNull();
    expect(leerFicha(null)).toBeNull();
  });

  it("alternarFicha: una a la vez y tocar de nuevo la quita", () => {
    expect(alternarFicha(null, "dolor")).toBe("dolor");
    expect(alternarFicha("dolor", "muy_pesado")).toBe("muy_pesado");
    expect(alternarFicha("muy_pesado", "muy_pesado")).toBeNull();
  });

  it("textoMolestia lista los ejercicios con dolor y nada más", () => {
    const f = [
      { nombre: "Sentadilla búlgara", ficha: "dolor" as const },
      { nombre: "Press", ficha: "muy_pesado" as const },
    ];
    expect(hayDolor(f)).toBe(true);
    expect(textoMolestia(f)).toBe("Reportó una molestia en: Sentadilla búlgara");
    expect(textoOtrasFichas(f)).toBe("Muy pesado: Press");
    expect(textoMolestia([{ nombre: "Press", ficha: "muy_pesado" }])).toBeNull();
    expect(textoOtrasFichas([{ nombre: "A", ficha: "dolor" }])).toBeNull();
  });

  it("leerFichasDeDatos tolera datos viejos o rotos", () => {
    expect(leerFichasDeDatos(undefined)).toEqual([]);
    expect(leerFichasDeDatos([{ nombre: "A", ficha: "dolor" }, { nombre: "B", ficha: "x" }, 3])).toEqual([
      { nombre: "A", ficha: "dolor" },
    ]);
  });

  it("dolorPrimero mantiene el orden relativo", () => {
    expect(dolorPrimero([1, 2, 3, 4], (n) => n % 2 === 0)).toEqual([2, 4, 1, 3]);
  });
});
