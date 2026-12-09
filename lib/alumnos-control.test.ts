import { describe, expect, it } from "vitest";
import { correoDeControl, DOMINIO_CORREO_CONTROL, esCorreoDeControl } from "./alumnos-control";

describe("correo de relleno de los alumnos de control", () => {
  it("es único por id y cae en el dominio reservado", () => {
    const a = correoDeControl("0f8a2c1e-1111-4222-8333-444455556666");
    const b = correoDeControl("0f8a2c1e-1111-4222-8333-444455556667");
    expect(a).not.toBe(b);
    expect(a.endsWith(`@${DOMINIO_CORREO_CONTROL}`)).toBe(true);
    expect(DOMINIO_CORREO_CONTROL.endsWith(".invalid")).toBe(true);
  });

  it("se guarda en minúsculas, como el resto de los emails", () => {
    expect(correoDeControl("ABC")).toBe(`control-abc@${DOMINIO_CORREO_CONTROL}`);
  });

  it("se reconoce aunque venga con mayúsculas o espacios", () => {
    expect(esCorreoDeControl(correoDeControl("x"))).toBe(true);
    expect(esCorreoDeControl(`  Control-X@${DOMINIO_CORREO_CONTROL.toUpperCase()} `)).toBe(true);
  });

  it("no confunde correos reales", () => {
    expect(esCorreoDeControl("alumno@gmail.com")).toBe(false);
    expect(esCorreoDeControl(`alumno@otro${DOMINIO_CORREO_CONTROL}.com`)).toBe(false);
    expect(esCorreoDeControl(`alumno@sub${DOMINIO_CORREO_CONTROL}`)).toBe(false);
  });
});
