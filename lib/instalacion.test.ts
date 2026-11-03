import { describe, expect, it } from "vitest";
import { debeMostrarRecordatorio, DIAS_ENTRE_RECORDATORIOS } from "./instalacion";

const DIA = 24 * 60 * 60 * 1000;

describe("debeMostrarRecordatorio", () => {
  it("se muestra si nunca se cerró", () => {
    expect(debeMostrarRecordatorio(1000, null)).toBe(true);
  });

  it("no vuelve antes del plazo", () => {
    const cerrado = 10 * DIA;
    expect(debeMostrarRecordatorio(cerrado + DIA, cerrado)).toBe(false);
  });

  it("vuelve cumplido el plazo", () => {
    const cerrado = 10 * DIA;
    expect(debeMostrarRecordatorio(cerrado + DIAS_ENTRE_RECORDATORIOS * DIA, cerrado)).toBe(true);
  });

  it("un valor guardado roto cuenta como nunca cerrado", () => {
    expect(debeMostrarRecordatorio(1000, Number.NaN)).toBe(true);
  });
});
