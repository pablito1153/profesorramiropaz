import { describe, expect, it } from "vitest";
import { fechaCorta } from "./fecha";
import { resumenPlan } from "./resumen-plan";

const hoy = new Date(2026, 8, 28); // 28/09/2026

describe("resumenPlan", () => {
  it("sin período cargado, no hay filas", () => {
    expect(
      resumenPlan({ periodoInicio: null, periodoFin: null, cantidadSemanas: null, entrenamientosPorSemana: 3 }, hoy),
    ).toEqual({ hayPeriodo: false, filas: [] });
  });

  it("período en curso: fechas, semana actual y meta por semana", () => {
    expect(
      resumenPlan(
        { periodoInicio: "2026-09-14", periodoFin: "2026-10-11", cantidadSemanas: 4, entrenamientosPorSemana: 3 },
        hoy,
      ),
    ).toEqual({
      hayPeriodo: true,
      filas: [
        { etiqueta: "Período", valor: "14/09/2026 al 11/10/2026" },
        { etiqueta: "Semana actual", valor: "Semana 3 de 4" },
        { etiqueta: "Por semana", valor: "3 entrenamientos" },
      ],
    });
  });

  it("sin cantidad de semanas cargada, la calcula de las fechas", () => {
    const { filas } = resumenPlan(
      { periodoInicio: "2026-09-14", periodoFin: "2026-10-11", cantidadSemanas: null, entrenamientosPorSemana: 1 },
      hoy,
    );
    expect(filas[1]).toEqual({ etiqueta: "Semana actual", valor: "Semana 3 de 4" });
    expect(filas[2]).toEqual({ etiqueta: "Por semana", valor: "1 entrenamiento" });
  });

  it("antes de empezar o después de terminar, dice en qué estado está", () => {
    const base = { periodoFin: "2026-11-08", cantidadSemanas: 4, entrenamientosPorSemana: null };
    expect(resumenPlan({ ...base, periodoInicio: "2026-10-12" }, hoy).filas).toEqual([
      { etiqueta: "Período", valor: "12/10/2026 al 08/11/2026" },
      { etiqueta: "Semana actual", valor: `Empieza el ${fechaCorta("2026-10-12")}` },
    ]);
    expect(
      resumenPlan({ ...base, periodoInicio: "2026-08-17", periodoFin: "2026-09-13" }, hoy).filas[1],
    ).toEqual({ etiqueta: "Semana actual", valor: `Terminó el ${fechaCorta("2026-09-13")}` });
  });
});
