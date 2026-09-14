import { describe, expect, it } from "vitest";
import { diasDeLaSemana } from "./fecha";

describe("diasDeLaSemana", () => {
  it("devuelve los 7 días de lunes a domingo de la semana que contiene la fecha", () => {
    // 16/09/2026 es miércoles.
    expect(diasDeLaSemana("2026-09-16")).toEqual([
      "2026-09-14",
      "2026-09-15",
      "2026-09-16",
      "2026-09-17",
      "2026-09-18",
      "2026-09-19",
      "2026-09-20",
    ]);
  });

  it("cruza el mes cuando la semana queda repartida entre dos meses", () => {
    // 01/09/2026 es martes: esa semana arranca el lunes 31 de agosto.
    expect(diasDeLaSemana("2026-09-01")).toEqual([
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
      "2026-09-04",
      "2026-09-05",
      "2026-09-06",
    ]);
  });

  it("da la misma semana sin importar con qué día de esa semana se la busque", () => {
    expect(diasDeLaSemana("2026-09-14")).toEqual(diasDeLaSemana("2026-09-20"));
  });
});
