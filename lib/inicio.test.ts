import { describe, expect, it } from "vitest";
import { primerNombre, resolverEstadoInicio, seccionesInicio } from "./inicio";

describe("resolverEstadoInicio", () => {
  it("sin sesión es un invitado", () => {
    expect(resolverEstadoInicio({ haySesion: false, alumno: null, admin: null })).toEqual({ tipo: "invitado" });
  });

  it("un alumno activo entra a todo, y avisa si además es admin", () => {
    expect(
      resolverEstadoInicio({ haySesion: true, alumno: { nombre: "Ana Pérez", activo: true }, admin: null }),
    ).toEqual({ tipo: "alumno", nombre: "Ana Pérez", esAdmin: false });
    expect(
      resolverEstadoInicio({
        haySesion: true,
        alumno: { nombre: "Ana Pérez", activo: true },
        admin: { nombre: "Ana" },
      }),
    ).toEqual({ tipo: "alumno", nombre: "Ana Pérez", esAdmin: true });
  });

  it("un alumno dado de baja queda afuera aunque tenga sesión", () => {
    expect(
      resolverEstadoInicio({ haySesion: true, alumno: { nombre: "Ana", activo: false }, admin: null }),
    ).toEqual({ tipo: "baja", nombre: "Ana" });
  });

  it("una cuenta sólo de admin va al panel", () => {
    expect(resolverEstadoInicio({ haySesion: true, alumno: null, admin: { nombre: "Rami" } })).toEqual({
      tipo: "admin",
      nombre: "Rami",
    });
  });

  it("una sesión sin alumno ni admin se trata como invitado", () => {
    expect(resolverEstadoInicio({ haySesion: true, alumno: null, admin: null })).toEqual({ tipo: "invitado" });
  });
});

describe("seccionesInicio", () => {
  it("con alumno, las tres secciones están abiertas y van directo", () => {
    const secciones = seccionesInicio({ tipo: "alumno", nombre: "Ana", esAdmin: false });
    expect(secciones.map((s) => [s.clave, s.bloqueada, s.href])).toEqual([
      ["entrenamiento", false, "/entrenamientos"],
      ["nutricion", false, "/nutricion"],
      ["historial", false, "/entrenamientos/historial"],
    ]);
  });

  it("sin sesión, bloqueadas y llevan al login que vuelve a la sección", () => {
    const secciones = seccionesInicio({ tipo: "invitado" });
    expect(secciones.every((s) => s.bloqueada)).toBe(true);
    expect(secciones.map((s) => s.href)).toEqual([
      "/login?next=%2Fentrenamientos",
      "/login?next=%2Fnutricion",
      "/login?next=%2Fentrenamientos%2Fhistorial",
    ]);
  });

  it("dado de baja, bloqueadas y sin destino", () => {
    const secciones = seccionesInicio({ tipo: "baja", nombre: "Ana" });
    expect(secciones.every((s) => s.bloqueada && s.href === null)).toBe(true);
  });
});

describe("primerNombre", () => {
  it("se queda con la primera palabra", () => {
    expect(primerNombre("  Ana María Pérez ")).toBe("Ana");
  });

  it("si es un email, usa lo de antes de la arroba", () => {
    expect(primerNombre("rami@gmail.com")).toBe("rami");
  });
});
