import { describe, expect, it } from "vitest";
import { NOVEDADES, VERSION_NOVEDADES, etiquetaVersion, novedadesPendientes } from "./novedades";

describe("novedadesPendientes", () => {
  it("pendiente si nunca vio ninguna o vio otra versión", () => {
    expect(novedadesPendientes(null)).toBe(true);
    expect(novedadesPendientes("2025.01")).toBe(true);
  });

  it("no pendiente si ya vio la versión vigente", () => {
    expect(novedadesPendientes(VERSION_NOVEDADES)).toBe(false);
  });
});

describe("etiquetaVersion", () => {
  it("nombra el mes del lanzamiento", () => {
    expect(etiquetaVersion("2026.10")).toBe("Octubre 2026");
    expect(etiquetaVersion("2027.01")).toBe("Enero 2027");
  });

  it("si no tiene el formato esperado, la deja como está", () => {
    expect(etiquetaVersion("beta")).toBe("beta");
  });
});

describe("configuración de novedades", () => {
  it("la versión tiene formato AAAA.MM", () => {
    expect(VERSION_NOVEDADES).toMatch(/^\d{4}\.\d{2}$/);
  });

  it("hay al menos una slide y los ids no se repiten", () => {
    expect(NOVEDADES.length).toBeGreaterThan(0);
    expect(new Set(NOVEDADES.map((n) => n.id)).size).toBe(NOVEDADES.length);
  });
});
