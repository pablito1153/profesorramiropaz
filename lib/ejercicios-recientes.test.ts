import { describe, expect, it } from "vitest";
import {
  esReciente,
  etiquetaUso,
  ordenarMenosUsadosPrimero,
  ultimoUsoPorEjercicio,
} from "./ejercicios-recientes";

const HOY = new Date(2026, 9, 7); // 7 de octubre de 2026

describe("ultimoUsoPorEjercicio", () => {
  it("se queda con la fecha más reciente de cada ejercicio", () => {
    const mapa = ultimoUsoPorEjercicio([
      { ejercicioId: "a", fecha: "2026-09-01" },
      { ejercicioId: "a", fecha: "2026-09-20" },
      { ejercicioId: "b", fecha: "2026-08-01" },
      { ejercicioId: "a", fecha: "2026-09-10" },
    ]);
    expect(mapa).toEqual({ a: "2026-09-20", b: "2026-08-01" });
  });

  it("acepta timestamps (toma la parte de fecha) y descarta filas inválidas", () => {
    const mapa = ultimoUsoPorEjercicio([
      { ejercicioId: "a", fecha: "2026-09-20T15:00:00+00:00" },
      { ejercicioId: "b", fecha: "no-es-fecha" },
      { ejercicioId: "", fecha: "2026-09-20" },
    ]);
    expect(mapa).toEqual({ a: "2026-09-20" });
  });

  it("sin filas devuelve un mapa vacío", () => {
    expect(ultimoUsoPorEjercicio([])).toEqual({});
  });
});

describe("etiquetaUso", () => {
  it("hoy, ayer y días", () => {
    expect(etiquetaUso("2026-10-07", HOY)).toBe("usado hoy");
    expect(etiquetaUso("2026-10-06", HOY)).toBe("usado ayer");
    expect(etiquetaUso("2026-10-03", HOY)).toBe("usado hace 4 días");
  });

  it("desde una semana cuenta semanas completas", () => {
    expect(etiquetaUso("2026-09-30", HOY)).toBe("usado hace 1 sem");
    expect(etiquetaUso("2026-09-23", HOY)).toBe("usado hace 2 sem");
    expect(etiquetaUso("2026-08-26", HOY)).toBe("usado hace 6 sem");
  });

  it("una fecha futura se trata como hoy", () => {
    expect(etiquetaUso("2026-10-20", HOY)).toBe("usado hoy");
  });

  it("sin uso o fecha inválida no hay etiqueta", () => {
    expect(etiquetaUso(undefined, HOY)).toBeNull();
    expect(etiquetaUso(null, HOY)).toBeNull();
    expect(etiquetaUso("basura", HOY)).toBeNull();
  });
});

describe("esReciente", () => {
  it("dentro de las 6 semanas es reciente, el borde incluido", () => {
    expect(esReciente("2026-10-07", HOY)).toBe(true);
    expect(esReciente("2026-08-26", HOY)).toBe(true); // 42 días
    expect(esReciente("2026-08-25", HOY)).toBe(false); // 43 días
  });

  it("fecha futura cuenta como reciente", () => {
    expect(esReciente("2026-11-01", HOY)).toBe(true);
  });

  it("sin uso o inválida no es reciente", () => {
    expect(esReciente(undefined, HOY)).toBe(false);
    expect(esReciente("basura", HOY)).toBe(false);
  });

  it("acepta otro umbral de semanas", () => {
    expect(esReciente("2026-09-20", HOY, 2)).toBe(false);
    expect(esReciente("2026-09-30", HOY, 2)).toBe(true);
  });
});

describe("ordenarMenosUsadosPrimero", () => {
  const ej = (id: string, nombre: string) => ({ id, nombre });

  it("nunca usados primero, después del más antiguo al más reciente, desempate por nombre", () => {
    const lista = [ej("1", "Zancada"), ej("2", "Press"), ej("3", "Remo"), ej("4", "Dominada"), ej("5", "Abdominal")];
    const mapa = { "1": "2026-09-01", "2": "2026-10-01", "3": "2026-09-01" };
    const orden = ordenarMenosUsadosPrimero(lista, mapa).map((e) => e.nombre);
    expect(orden).toEqual(["Abdominal", "Dominada", "Remo", "Zancada", "Press"]);
  });

  it("no muta la lista original y mismo nombre con distinto id queda estable", () => {
    const lista = [ej("1", "Press"), ej("2", "Press")];
    const orden = ordenarMenosUsadosPrimero(lista, { "2": "2026-09-01" });
    expect(orden.map((e) => e.id)).toEqual(["1", "2"]);
    expect(lista.map((e) => e.id)).toEqual(["1", "2"]);
    expect(ordenarMenosUsadosPrimero(lista, {}).map((e) => e.id)).toEqual(["1", "2"]);
  });

  it("ignora fechas inválidas del mapa como si no hubiera uso", () => {
    const lista = [ej("1", "B"), ej("2", "A")];
    expect(ordenarMenosUsadosPrimero(lista, { "1": "basura", "2": "2026-09-01" }).map((e) => e.id)).toEqual(["1", "2"]);
  });
});
