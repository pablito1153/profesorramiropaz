import { describe, expect, it } from "vitest";
import {
  DURACION_SESION_MAX,
  formatearDuracion,
  parsearDuracionSesion,
  segundosTranscurridos,
} from "./cronometro-sesion";

describe("segundosTranscurridos", () => {
  it("cuenta los segundos enteros desde el inicio", () => {
    expect(segundosTranscurridos(1_000, 1_000 + 65_900)).toBe(65);
  });

  it("nunca da negativo si el reloj del dispositivo retrocede", () => {
    expect(segundosTranscurridos(5_000, 1_000)).toBe(0);
  });
});

describe("formatearDuracion", () => {
  it("menos de una hora va como m:ss", () => {
    expect(formatearDuracion(0)).toBe("0:00");
    expect(formatearDuracion(65)).toBe("1:05");
    expect(formatearDuracion(3599)).toBe("59:59");
  });

  it("desde la hora va como h:mm:ss", () => {
    expect(formatearDuracion(3600)).toBe("1:00:00");
    expect(formatearDuracion(3725)).toBe("1:02:05");
  });
});

describe("parsearDuracionSesion", () => {
  it("acepta un entero en rango", () => {
    expect(parsearDuracionSesion("3725")).toBe(3725);
    expect(parsearDuracionSesion("0")).toBe(0);
    expect(parsearDuracionSesion(String(DURACION_SESION_MAX))).toBe(DURACION_SESION_MAX);
  });

  it("sin dato o dato inválido es null, no un error", () => {
    expect(parsearDuracionSesion(null)).toBeNull();
    expect(parsearDuracionSesion("")).toBeNull();
    expect(parsearDuracionSesion("abc")).toBeNull();
    expect(parsearDuracionSesion("12.5")).toBeNull();
    expect(parsearDuracionSesion("-3")).toBeNull();
    expect(parsearDuracionSesion(String(DURACION_SESION_MAX + 1))).toBeNull();
  });
});
