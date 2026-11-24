import { describe, expect, it } from "vitest";
import {
  alternarLimitacion,
  alturaEnCm,
  erroresDelPaso,
  pasoDeCampo,
  validarCuestionario,
  type RespuestasCuestionario,
} from "./cuestionario";

const COMPLETO: RespuestasCuestionario = {
  nacimientoDia: "14",
  nacimientoMes: "11",
  nacimientoAnio: "1990",
  peso: "72,5",
  altura: "175",
  condicionMedica: false,
  condicionMedicaDetalle: "",
  lesion: true,
  lesionDetalle: "  Esguince de tobillo hace 2 años ",
  limitaciones: ["rigidez", "articular"],
  limitacionFisicaOtro: "",
  nivelEntrenamiento: "retomando",
  diasEntrenamientoActual: "no_entrena",
  estadoFisico: 6,
  calidadSueno: 7,
  nivelEnergia: 5,
  objetivos: "Ganar fuerza",
  diasDeseados: "3",
  horasDeseadas: "4,5",
  comentariosAdicionales: "",
};

function errores(cambios: Partial<RespuestasCuestionario>) {
  const r = validarCuestionario({ ...COMPLETO, ...cambios });
  return r.ok ? {} : r.errores;
}

describe("validarCuestionario", () => {
  it("acepta un cuestionario completo y limpia los textos", () => {
    const r = validarCuestionario(COMPLETO);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.fechaNacimiento).toBe("1990-11-14");
    expect(r.datos.peso).toBe(72.5);
    expect(r.datos.horasDeseadas).toBe(4.5);
    expect(r.datos.lesionDetalle).toBe("Esguince de tobillo hace 2 años");
    expect(r.datos.condicionMedicaDetalle).toBeNull();
    expect(r.datos.limitaciones).toEqual(["rigidez", "articular"]);
    expect(r.datos.comentariosAdicionales).toBeNull();
  });

  it("no acepta las escalas sin tocar", () => {
    const e = errores({ estadoFisico: null, calidadSueno: null, nivelEnergia: null });
    expect(Object.keys(e)).toEqual(["estadoFisico", "calidadSueno", "nivelEnergia"]);
  });

  it("rechaza pesos imposibles", () => {
    expect(errores({ peso: "12" }).peso).toBeDefined();
    expect(errores({ peso: "533" }).peso).toBeDefined();
    expect(errores({ peso: "" }).peso).toBe("Falta tu peso.");
  });

  it("pasa la altura en metros a centímetros", () => {
    const r = validarCuestionario({ ...COMPLETO, altura: "1,75" });
    expect(r.ok && r.datos.altura).toBe(175);
  });

  it("rechaza alturas fuera de rango", () => {
    expect(errores({ altura: "40" }).altura).toBeDefined();
    expect(errores({ altura: "300" }).altura).toBeDefined();
  });

  it("no acepta 0 horas por semana", () => {
    expect(errores({ horasDeseadas: "0" }).horasDeseadas).toBeDefined();
  });

  it("pide el detalle sólo cuando la respuesta es Sí", () => {
    expect(errores({ condicionMedica: true }).condicionMedicaDetalle).toBeDefined();
    expect(errores({ lesion: true, lesionDetalle: " " }).lesionDetalle).toBeDefined();
    expect(errores({ lesion: false, lesionDetalle: "" }).lesionDetalle).toBeUndefined();
    expect(errores({ lesion: null }).lesion).toBeDefined();
  });

  it("exige al menos una limitación válida y Ninguna sola", () => {
    expect(errores({ limitaciones: [] }).limitaciones).toBeDefined();
    expect(errores({ limitaciones: ["otra"] }).limitaciones).toBeDefined();
    expect(errores({ limitaciones: ["ninguna", "rigidez"] }).limitaciones).toBeDefined();
  });

  it("rechaza una fecha que no existe", () => {
    expect(errores({ nacimientoDia: "31", nacimientoMes: "2" }).nacimiento).toMatch(/no existe/);
    expect(errores({ nacimientoAnio: "" }).nacimiento).toMatch(/Completá/);
  });
});

describe("alturaEnCm", () => {
  it("sólo convierte valores que no pueden ser centímetros", () => {
    expect(alturaEnCm(1.8)).toBe(180);
    expect(alturaEnCm(168)).toBe(168);
  });
});

describe("alternarLimitacion", () => {
  it("suma y saca limitaciones, en orden fijo", () => {
    expect(alternarLimitacion(["fatiga"], "rigidez")).toEqual(["rigidez", "fatiga"]);
    expect(alternarLimitacion(["rigidez", "fatiga"], "rigidez")).toEqual(["fatiga"]);
  });

  it("Ninguna saca las demás y cualquier otra saca Ninguna", () => {
    expect(alternarLimitacion(["rigidez", "fatiga"], "ninguna")).toEqual(["ninguna"]);
    expect(alternarLimitacion(["ninguna"], "articular")).toEqual(["articular"]);
  });
});

describe("pasos", () => {
  it("ubica cada pregunta en su paso", () => {
    expect(pasoDeCampo("altura")).toBe(0);
    expect(pasoDeCampo("limitaciones")).toBe(1);
    expect(pasoDeCampo("nivelEnergia")).toBe(2);
    expect(pasoDeCampo("horasDeseadas")).toBe(3);
  });

  it("filtra los errores de un paso", () => {
    const r = validarCuestionario({ ...COMPLETO, peso: "", objetivos: "" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(erroresDelPaso(r.errores, 0))).toEqual(["peso"]);
    expect(Object.keys(erroresDelPaso(r.errores, 3))).toEqual(["objetivos"]);
  });
});
