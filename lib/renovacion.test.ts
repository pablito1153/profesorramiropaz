import { describe, expect, it } from "vitest";
import {
  etiquetaMes,
  fechaDeCobro,
  inicioDeRenovacion,
  mesDeLaCuota,
  mesesParaLaPlata,
  mesMasRepetido,
  sumarDias,
} from "./renovacion";

const HOY = "2026-12-28";

describe("inicioDeRenovacion", () => {
  it("arranca el día después del vencimiento, aunque falten días", () => {
    expect(inicioDeRenovacion("2027-01-03", HOY)).toBe("2027-01-04");
    expect(inicioDeRenovacion("2026-12-31", HOY)).toBe("2027-01-01");
  });
  it("si venció hace poco sigue pegado; si venció hace rato arranca hoy", () => {
    expect(inicioDeRenovacion("2026-12-25", HOY)).toBe("2026-12-26");
    expect(inicioDeRenovacion("2026-12-20", HOY)).toBe("2026-12-21");
    expect(inicioDeRenovacion("2026-12-19", HOY)).toBe(HOY);
    expect(inicioDeRenovacion(null, HOY)).toBe(HOY);
  });
});

describe("mes de la plata", () => {
  it("renovar a fin de diciembre es la cuota de enero", () => {
    expect(mesDeLaCuota("2026-12-29", 4)).toBe("2027-01");
    expect(mesDeLaCuota("2026-12-05", 4)).toBe("2026-12");
    expect(mesDeLaCuota("2026-12-29", 1)).toBe("2027-01");
    // Un período largo se cobra al principio: no se va a febrero ni marzo.
    expect(mesDeLaCuota("2027-01-04", 12)).toBe("2027-01");
  });
  it("ofrece este mes y el que viene, más el sugerido si es otro", () => {
    expect(mesesParaLaPlata(HOY, "2027-01")).toEqual(["2026-12", "2027-01"]);
    expect(mesesParaLaPlata(HOY, "2027-02")).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(etiquetaMes("2027-01")).toBe("enero 2027");
  });
  it("la fecha de cobro cae en el mes elegido", () => {
    expect(fechaDeCobro("2026-12", HOY)).toBe(HOY);
    expect(fechaDeCobro("2027-01", HOY)).toBe("2027-01-01");
    expect(fechaDeCobro("2027-13", HOY)).toBeNull();
    expect(fechaDeCobro("2062-01", HOY)).toBeNull();
    expect(fechaDeCobro("", HOY)).toBeNull();
  });
  it("para varios propone el mes más repetido", () => {
    expect(mesMasRepetido(["2027-01", "2026-12", "2027-01"])).toBe("2027-01");
    expect(mesMasRepetido([])).toBeNull();
  });
});

it("sumarDias cruza de año", () => {
  expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
  expect(sumarDias("2027-01-01", -1)).toBe("2026-12-31");
});
