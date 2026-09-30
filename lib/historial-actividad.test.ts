import { describe, expect, it } from "vitest";
import { detalleSesion, duracionSesion, indiceMes, lineaDeTiempo, marcasPorDia, moverMes, rangoMeses, resumenMes } from "./historial-actividad";

describe("moverMes", () => {
  it("cruza años para los dos lados", () => {
    expect(moverMes({ anio: 2026, mes: 1 }, -1)).toEqual({ anio: 2025, mes: 12 });
    expect(moverMes({ anio: 2025, mes: 12 }, 1)).toEqual({ anio: 2026, mes: 1 });
    expect(moverMes({ anio: 2026, mes: 9 }, -24)).toEqual({ anio: 2024, mes: 9 });
  });

  it("indiceMes ordena meses", () => {
    expect(indiceMes({ anio: 2025, mes: 12 }) < indiceMes({ anio: 2026, mes: 1 })).toBe(true);
  });
});

describe("rangoMeses", () => {
  it("va del mes del primer registro al de hoy", () => {
    expect(rangoMeses(["2026-09-10", "2024-03-02", "2025-01-01"], "2026-09-30")).toEqual({
      desde: { anio: 2024, mes: 3 },
      hasta: { anio: 2026, mes: 9 },
    });
  });

  it("sin registros, sólo el mes de hoy", () => {
    expect(rangoMeses([], "2026-09-30")).toEqual({ desde: { anio: 2026, mes: 9 }, hasta: { anio: 2026, mes: 9 } });
  });
});

describe("resumenMes", () => {
  it("cuenta sólo el mes pedido", () => {
    const r = resumenMes(
      [{ fecha: "2026-09-01" }, { fecha: "2026-09-28" }, { fecha: "2026-08-31" }],
      [
        { fecha: "2026-09-28", duracionMinutos: 120 },
        { fecha: "2026-09-12", duracionMinutos: 45 },
        { fecha: "2026-10-01", duracionMinutos: 60 },
      ],
      { anio: 2026, mes: 9 },
    );
    expect(r).toEqual({ entrenamientos: 2, actividades: 2, minutosActividad: 165 });
  });
});

describe("marcasPorDia", () => {
  it("un día puede tener las dos marcas", () => {
    const m = marcasPorDia([{ fecha: "2026-09-28" }], [{ fecha: "2026-09-28" }, { fecha: "2026-09-27" }]);
    expect(m.get("2026-09-28")).toEqual({ entrenamiento: true, extra: true });
    expect(m.get("2026-09-27")).toEqual({ entrenamiento: false, extra: true });
    expect(m.has("2026-09-26")).toBe(false);
  });
});

describe("lineaDeTiempo", () => {
  it("mezcla por fecha descendente, con la rutina primero en el mismo día", () => {
    const items = lineaDeTiempo(
      [{ fecha: "2026-09-28", id: "s1" }, { fecha: "2026-09-26", id: "s2" }],
      [{ fecha: "2026-09-28", id: "a1" }, { fecha: "2026-09-27", id: "a2" }],
    );
    expect(items.map((i) => (i.tipo === "entrenamiento" ? i.sesion.id : i.actividad.id))).toEqual(["s1", "a1", "a2", "s2"]);
  });
});

describe("duracionSesion / detalleSesion", () => {
  it("redondea al minuto y omite lo que no hay", () => {
    expect(duracionSesion(3480)).toBe("58 min");
    expect(duracionSesion(4200)).toBe("1 h 10 min");
    expect(duracionSesion(null)).toBeNull();
    expect(detalleSesion({ duracionSegundos: 3480, ejercicios: [1, 2, 3, 4, 5, 6] })).toBe("58 min · 6 ejercicios");
    expect(detalleSesion({ duracionSegundos: null, ejercicios: [1] })).toBe("1 ejercicio");
    expect(detalleSesion({ duracionSegundos: null, ejercicios: [] })).toBe("");
  });
});
