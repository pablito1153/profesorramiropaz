import { describe, expect, it } from "vitest";
import { destinoLogin } from "./destino-login";

describe("destinoLogin", () => {
  it("sin destino, vuelve al inicio", () => {
    expect(destinoLogin(null)).toBe("/");
    expect(destinoLogin("")).toBe("/");
  });

  it("acepta el inicio y las secciones del alumno", () => {
    expect(destinoLogin("/")).toBe("/");
    expect(destinoLogin("/entrenamientos")).toBe("/entrenamientos");
    expect(destinoLogin("/entrenamientos/historial")).toBe("/entrenamientos/historial");
    expect(destinoLogin("/nutricion")).toBe("/nutricion");
    expect(destinoLogin("/nutricion/agenda")).toBe("/nutricion/agenda");
  });

  it("rechaza cualquier otra cosa", () => {
    expect(destinoLogin("/admin")).toBe("/");
    expect(destinoLogin("//evil.com")).toBe("/");
    expect(destinoLogin("https://evil.com/entrenamientos")).toBe("/");
    expect(destinoLogin("/entrenamientosfalsos")).toBe("/");
    expect(destinoLogin("/nutricion-falsa")).toBe("/");
  });
});
