import { describe, expect, it } from "vitest";
import { construirGrillaMes } from "./fecha";

/**
 * La grilla de la Agenda de Nutrición: siempre múltiplo de 7 (semanas
 * completas, lunes a domingo) y el relleno de meses lindantes marcado con
 * `delMesActual: false` para poder atenuarlo sin ocultarlo.
 */
describe("construirGrillaMes", () => {
  it("no agrega relleno inicial cuando el mes arranca un lunes", () => {
    // 1° de junio de 2026 es lunes.
    const celdas = construirGrillaMes(2026, 6);
    expect(celdas.length % 7).toBe(0);
    expect(celdas[0]).toEqual({ fecha: "2026-06-01", delMesActual: true });
    expect(celdas.at(-1)).toEqual({ fecha: "2026-07-05", delMesActual: false });
  });

  it("agrega relleno de ambos meses lindantes cuando el mes no arranca un lunes", () => {
    // 1° de septiembre de 2026 es martes: un día de relleno de agosto.
    const celdas = construirGrillaMes(2026, 9);
    expect(celdas.length).toBe(35);
    expect(celdas[0]).toEqual({ fecha: "2026-08-31", delMesActual: false });
    expect(celdas[1]).toEqual({ fecha: "2026-09-01", delMesActual: true });
    expect(celdas[30]).toEqual({ fecha: "2026-09-30", delMesActual: true });
    expect(celdas[31]).toEqual({ fecha: "2026-10-01", delMesActual: false });
  });
});
