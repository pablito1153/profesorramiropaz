import { describe, expect, it } from "vitest";
import { ERROR_CELULAR, validarDatosPaciente, validarMontoCobro } from "./validacion-paciente";

describe("validarDatosPaciente", () => {
  it("normaliza el celular y guarda mail y DNI vacíos como null", () => {
    expect(validarDatosPaciente({ nombre: " Martín ", telefono: "+54 9 3525 41-2345", email: "", dni: " " })).toEqual({
      ok: true,
      datos: { nombre: "Martín", telefono: "3525412345", email: null, dni: null },
    });
  });

  it("guarda mail y DNI cuando vienen", () => {
    const r = validarDatosPaciente({ nombre: "Ana Gómez", telefono: "3525412345", email: " Ana@Mail.com ", dni: "30.123.456" });
    expect(r).toEqual({
      ok: true,
      datos: { nombre: "Ana Gómez", telefono: "3525412345", email: "ana@mail.com", dni: "30123456" },
    });
  });

  it("pide un nombre", () => {
    expect(validarDatosPaciente({ nombre: "M", telefono: "3525412345" })).toEqual({ ok: false, error: "Escribí el nombre del paciente." });
  });

  it("explica cómo cargar el celular", () => {
    expect(validarDatosPaciente({ nombre: "Martín", telefono: "412345" })).toEqual({ ok: false, error: ERROR_CELULAR });
    expect(ERROR_CELULAR).toBe("Revisá el celular: 10 números con la característica, sin 0 ni 15.");
  });

  it("rechaza un mail mal escrito", () => {
    expect(validarDatosPaciente({ nombre: "Martín", telefono: "3525412345", email: "x@" })).toEqual({
      ok: false,
      error: "Revisá el mail (o dejalo vacío).",
    });
  });
});

describe("validarMontoCobro", () => {
  it("acepta enteros positivos, con o sin puntos de miles", () => {
    expect(validarMontoCobro("40000")).toEqual({ ok: true, monto: 40000 });
    expect(validarMontoCobro("40.000")).toEqual({ ok: true, monto: 40000 });
  });

  it("rechaza vacío, cero, negativos y decimales", () => {
    for (const v of ["", "0", "-5", "12,5", "abc"]) {
      expect(validarMontoCobro(v)).toEqual({ ok: false, error: "El monto tiene que ser un número entero mayor a 0." });
    }
  });
});
