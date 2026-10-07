import { describe, expect, it } from "vitest";
import {
  BITRATE_VIDEO,
  DURACION_MAXIMA_SEGUNDOS,
  TAMANO_MAXIMO_BYTES,
  calcularParametrosCompresion,
  mensajeErrorVideo,
  rutaVideo,
  validarVideoComprimido,
} from "./comprimir-video";

describe("calcularParametrosCompresion", () => {
  it("achica un video horizontal 1080p a 854x480 sin deformarlo", () => {
    const r = calcularParametrosCompresion({ ancho: 1920, alto: 1080, duracionSegundos: 10 });
    expect(r).toMatchObject({ ok: true, ancho: 854, alto: 480, bitrate: BITRATE_VIDEO });
  });

  it("achica un video vertical 1080x1920 a 480x854", () => {
    const r = calcularParametrosCompresion({ ancho: 1080, alto: 1920, duracionSegundos: 10 });
    expect(r).toMatchObject({ ok: true, ancho: 480, alto: 854 });
  });

  it("deja medidas pares (el codec H.264 las pide)", () => {
    const r = calcularParametrosCompresion({ ancho: 1001, alto: 777, duracionSegundos: 5 });
    if (!r.ok) throw new Error("debía aceptar");
    expect(r.ancho % 2).toBe(0);
    expect(r.alto % 2).toBe(0);
  });

  it("no agranda un video chico", () => {
    const r = calcularParametrosCompresion({ ancho: 320, alto: 240, duracionSegundos: 5 });
    expect(r).toMatchObject({ ok: true, ancho: 320, alto: 240 });
  });

  it("rechaza lo que dura más del máximo", () => {
    const r = calcularParametrosCompresion({ ancho: 1280, alto: 720, duracionSegundos: DURACION_MAXIMA_SEGUNDOS + 5 });
    expect(r).toMatchObject({ ok: false, motivo: "duracion" });
  });

  it("acepta justo el máximo", () => {
    expect(calcularParametrosCompresion({ ancho: 1280, alto: 720, duracionSegundos: DURACION_MAXIMA_SEGUNDOS }).ok).toBe(true);
  });

  it("rechaza duración o medidas inválidas", () => {
    expect(calcularParametrosCompresion({ ancho: 1280, alto: 720, duracionSegundos: 0 })).toMatchObject({ ok: false, motivo: "ilegible" });
    expect(calcularParametrosCompresion({ ancho: 1280, alto: 720, duracionSegundos: Infinity })).toMatchObject({ ok: false, motivo: "ilegible" });
    expect(calcularParametrosCompresion({ ancho: 0, alto: 720, duracionSegundos: 5 })).toMatchObject({ ok: false, motivo: "ilegible" });
  });

  it("20 s a ese bitrate entran holgados en el tope", () => {
    expect((BITRATE_VIDEO / 8) * DURACION_MAXIMA_SEGUNDOS).toBeLessThan(TAMANO_MAXIMO_BYTES / 2);
  });
});

describe("validarVideoComprimido", () => {
  it("acepta un mp4 chico", () => {
    expect(validarVideoComprimido({ bytes: 1_800_000, tipo: "video/mp4" })).toEqual({ ok: true });
  });
  it("rechaza lo que pasa el tope", () => {
    expect(validarVideoComprimido({ bytes: TAMANO_MAXIMO_BYTES + 1, tipo: "video/mp4" })).toMatchObject({ ok: false, motivo: "tamano" });
  });
  it("acepta justo el tope", () => {
    expect(validarVideoComprimido({ bytes: TAMANO_MAXIMO_BYTES, tipo: "video/mp4" }).ok).toBe(true);
  });
  it("rechaza otro formato o vacío", () => {
    expect(validarVideoComprimido({ bytes: 1000, tipo: "video/webm" })).toMatchObject({ ok: false, motivo: "formato" });
    expect(validarVideoComprimido({ bytes: 0, tipo: "video/mp4" })).toMatchObject({ ok: false, motivo: "ilegible" });
  });
});

describe("rutaVideo", () => {
  it("arma alumno/uuid.mp4", () => {
    expect(rutaVideo("a1", "b2")).toBe("a1/b2.mp4");
  });
});

describe("mensajeErrorVideo", () => {
  it("tiene un texto claro por cada motivo", () => {
    for (const m of ["duracion", "tamano", "formato", "ilegible", "sin_soporte", "red", "cuota"] as const) {
      expect(mensajeErrorVideo(m).length).toBeGreaterThan(10);
    }
    expect(mensajeErrorVideo("duracion")).toContain(String(DURACION_MAXIMA_SEGUNDOS));
  });
});
