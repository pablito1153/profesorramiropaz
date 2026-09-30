import { describe, expect, it } from "vitest";
import { NOVEDADES, VERSION_NOVEDADES, etiquetaVersion, novedadesPendientes } from "./novedades";

describe("novedadesPendientes", () => {
  it("pendiente si nunca vio ninguna o vio otra versión", () => {
    expect(novedadesPendientes(null)).toBe(true);
    expect(novedadesPendientes("1.0")).toBe(true);
  });

  it("no pendiente si ya vio la versión vigente", () => {
    expect(novedadesPendientes(VERSION_NOVEDADES)).toBe(false);
  });
});

describe("etiquetaVersion", () => {
  it("la muestra como versión de la app", () => {
    expect(etiquetaVersion("2.0")).toBe("Versión 2.0");
  });
});

describe("configuración de novedades", () => {
  it("es una versión mayor (2.0, 3.0…)", () => {
    expect(VERSION_NOVEDADES).toMatch(/^\d+\.0$/);
  });

  it("hay al menos una slide y los ids no se repiten", () => {
    expect(NOVEDADES.length).toBeGreaterThan(0);
    expect(new Set(NOVEDADES.map((n) => n.id)).size).toBe(NOVEDADES.length);
  });
});
