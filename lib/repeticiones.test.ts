import { describe, expect, it } from "vitest";
import {
  etiquetaColumnaCarga,
  formatearObjetivo,
  formatearRepeticiones,
  parsearUnidadTiempo,
  sufijoMedida,
} from "./repeticiones";

describe("sufijoMedida", () => {
  it("no pone unidad si es por repeticiones", () => {
    expect(sufijoMedida({ tipoMedida: "repeticiones" })).toBe("");
  });

  it("usa segundos cuando el ejercicio es por tiempo sin unidad explícita", () => {
    expect(sufijoMedida({ tipoMedida: "tiempo" })).toBe("s");
  });

  it("usa minutos cuando esa es la unidad elegida", () => {
    expect(sufijoMedida({ tipoMedida: "tiempo", unidadTiempo: "minutos" })).toBe("min");
  });

  it("combina unidad y por lado", () => {
    expect(sufijoMedida({ tipoMedida: "tiempo", unidadTiempo: "minutos", porLado: true })).toBe("minx2");
  });

  it("ignora la unidad si el ejercicio no es por tiempo", () => {
    expect(sufijoMedida({ tipoMedida: "repeticiones", unidadTiempo: "minutos", porLado: true })).toBe("x2");
  });
});

describe("formatearRepeticiones", () => {
  it("mantiene el formato de siempre para repeticiones uniformes", () => {
    expect(formatearRepeticiones(4, "10")).toBe("4x10");
  });

  it("muestra el detalle por serie cuando es variable", () => {
    expect(formatearRepeticiones(4, "8-8-6-4")).toBe("8-8-6-4");
  });

  it("agrega la unidad de tiempo elegida", () => {
    expect(formatearRepeticiones(3, "2", { tipoMedida: "tiempo", unidadTiempo: "minutos" })).toBe("3x2min");
  });

  it("al fallo tapa el número por serie", () => {
    expect(formatearRepeticiones(4, "8-8-6-4", { alFallo: true })).toBe("4x fallo");
  });
});

describe("formatearObjetivo", () => {
  it("escribe al fallo en palabras", () => {
    expect(formatearObjetivo(4, "10", { alFallo: true })).toBe("4 series al fallo");
  });

  it("usa singular con una sola serie", () => {
    expect(formatearObjetivo(1, "10", { alFallo: true })).toBe("1 serie al fallo");
  });

  it("cae en el formato corto cuando no es al fallo", () => {
    expect(formatearObjetivo(4, "45", { tipoMedida: "tiempo" })).toBe("4x45s");
  });
});

describe("etiquetaColumnaCarga", () => {
  it("dice Reps por defecto", () => {
    expect(etiquetaColumnaCarga({ tipoMedida: "repeticiones" })).toBe("Reps");
  });

  it("distingue segundos de minutos", () => {
    expect(etiquetaColumnaCarga({ tipoMedida: "tiempo" })).toBe("Seg");
    expect(etiquetaColumnaCarga({ tipoMedida: "tiempo", unidadTiempo: "minutos" })).toBe("Min");
  });
});

describe("parsearUnidadTiempo", () => {
  it("acepta las dos unidades válidas", () => {
    expect(parsearUnidadTiempo("segundos")).toBe("segundos");
    expect(parsearUnidadTiempo("minutos")).toBe("minutos");
  });

  it("rechaza cualquier otra cosa", () => {
    expect(parsearUnidadTiempo("horas")).toBeNull();
    expect(parsearUnidadTiempo(undefined)).toBeNull();
  });
});
