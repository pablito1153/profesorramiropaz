import { describe, expect, it } from "vitest";
import { inicioDeSemana, nombreDiaRelativo, resumenSemana } from "./resumen-semanal";

describe("inicioDeSemana", () => {
  it("es el lunes, también para el domingo y a través de meses", () => {
    expect(inicioDeSemana("2026-09-28")).toBe("2026-09-28"); // lunes
    expect(inicioDeSemana("2026-10-04")).toBe("2026-09-28"); // domingo
    expect(inicioDeSemana("2026-10-01")).toBe("2026-09-28");
    expect(inicioDeSemana("2026-03-01")).toBe("2026-02-23");
  });
});

describe("resumenSemana", () => {
  it("cuenta lunes a domingo de la semana de hoy", () => {
    const r = resumenSemana(
      {
        fechasSesiones: ["2026-09-27", "2026-09-28", "2026-09-30", "2026-09-30"],
        actividades: [
          { fecha: "2026-09-27", duracionMinutos: 60 },
          { fecha: "2026-09-29", duracionMinutos: 120 },
          { fecha: "2026-10-01", duracionMinutos: 90 },
        ],
      },
      "2026-10-01",
    );
    expect(r).toEqual({ desde: "2026-09-28", hasta: "2026-10-04", entrenamientos: 3, actividades: 2, minutosActividad: 210 });
  });

  it("semana vacía", () => {
    expect(resumenSemana({ fechasSesiones: [], actividades: [] }, "2026-09-28")).toMatchObject({
      entrenamientos: 0,
      actividades: 0,
      minutosActividad: 0,
    });
  });
});

describe("nombreDiaRelativo", () => {
  it("hoy, ayer y si no el día de la semana con fecha", () => {
    expect(nombreDiaRelativo("2026-09-28", "2026-09-28")).toBe("Hoy");
    expect(nombreDiaRelativo("2026-09-27", "2026-09-28")).toBe("Ayer");
    const otro = nombreDiaRelativo("2026-09-25", "2026-09-28");
    expect(otro).toMatch(/^[A-ZÁÉÍÓÚ]/);
    expect(otro).toContain("25");
    expect(otro).not.toContain(".");
  });
});
